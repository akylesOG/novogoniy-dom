import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { addLampGlow, addSnowStreaks, applyCinematicLook, ensureLookTextures, LOOK_TEX } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import {
  bakeCommon, bakeDesign, bakePreview, BW, BH, bounds, DESIGNS, inKey, inside, KEYS, makeSheen, outKey, outline, previewKey, sceneKey,
  STAND_H, STAND_TOP, type Design, type Pt,
} from './art';

type Img = Phaser.GameObjects.Image;
type St = 'pick' | 'trace' | 'crumble' | 'polish' | 'place' | 'light' | 'end';
interface Book { made: Partial<Record<Design, number>>; gallery: { design: Design; acc: number; hue: number }[] }

const D = { stand: 2, block: 3, sculpt: 5, tile: 8, fx: 12, chisel: 14 } as const;
const CELL = 24;
const PALETTE = [0xff5a4a, 0xffb23a, 0x7ee06a, 0x4ab8ff, 0xb87bff, 0xff7ac8];
const lerpC = (a: number, b: number, t: number) => {
  const r = (a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * t, g = (a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * t, bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};
const palAt = (p: number) => { const n = PALETTE.length, q = ((p % n) + n) % n, i = Math.floor(q); return lerpC(PALETTE[i], PALETTE[(i + 1) % n], q - i); };

/**
 * ICE SCULPTURE on the pond (room 'pond'). pick a design → trace the dotted outline with a chisel (smoothed, generous tolerance)
 * → the outside chunks crack off and crumble → rub to polish (sparkle + sheen sweep) → drag onto the stand → coloured lanterns light it.
 * quality = share of chisel samples that stayed near the line. Saved state = Book { made, gallery }.
 */
export default class IceSculptScene extends ChoreScene {
  private st: St = 'pick';
  private fast = false;
  private design: Design = 'swan';
  private book: Book = { made: {}, gallery: [] };
  private cx = W / 2;
  private cy = 0;
  private standY = 0;
  private tol = 36;
  private need = 0.9;
  private pts: Pt[] = [];
  private covered = new Uint8Array(0);
  private coveredN = 0;
  private on = 0;
  private off = 0;
  private down = false;
  private tx = 0;
  private ty = 0;
  private chx = 0;
  private chy = 0;
  private chActive = false;
  private lastCut: Pt | null = null;
  private travel = 0;
  private sndT = 0;
  private dotsDirty = true;
  private dotsT = 0;
  private cards: { id: Design; x: number; y: number; locked: boolean; parts: Phaser.GameObjects.GameObject[] }[] = [];
  private sc!: Phaser.GameObjects.Container;
  private blockImg!: Img;
  private inImg!: Img;
  private shine!: Img;
  private sheenImg!: Img;
  private litImg!: Img;
  private chisel!: Img;
  private dotsG!: Phaser.GameObjects.Graphics;
  private grooveG!: Phaser.GameObjects.Graphics;
  private lightG!: Phaser.GameObjects.Graphics;
  private flashG!: Phaser.GameObjects.Graphics;
  private chips!: Phaser.GameObjects.Particles.ParticleEmitter;
  private twinkle!: Phaser.GameObjects.Particles.ParticleEmitter;
  private pctPill!: Pill;
  private sheenDraw: (t: number) => void = () => {};
  private polCells = new Float32Array(0);
  private polValid: number[] = [];
  private polPct = 0;
  private polR = 40;
  private polDone = false;
  private lastPx = 0;
  private lastPy = 0;
  private hasLast = false;
  private stand!: Img;
  private lanterns: { body: Img; glow: Phaser.GameObjects.Image[]; on: number }[] = [];
  private baseGlow!: Img;
  private litOn = 0;
  private litT = 0;
  private dragging = false;
  private dgx = 0;
  private dgy = 0;
  private dragMoved = 0;
  private tgt: Pt = { x: 0, y: 0 };
  private crumbled = 0;
  private tilesN = 0;
  private hue = 0;

  constructor() { super('icesculpt'); }

  protected build(): void {
    Object.assign(this, {
      st: 'pick', cards: [], covered: new Uint8Array(0), coveredN: 0, on: 0, off: 0, down: false, chActive: false, lastCut: null, travel: 0, sndT: 0,
      dotsDirty: true, polPct: 0, polDone: false, hasLast: false, lanterns: [], litOn: 0, litT: 0, dragging: false, dragMoved: 0, crumbled: 0, tilesN: 0, hue: 0,
    });
    const q = new URLSearchParams(location.search);
    this.fast = q.get('sculptFast') === '1';
    this.tol = this.fast ? 90 : 38;
    this.need = this.fast ? 0.6 : 0.9;
    this.polR = this.fast ? 90 : 44;
    const saved = store.chore('icesculpt').state as Partial<Book> | undefined;
    this.book = { made: { ...(saved?.made ?? {}) }, gallery: [...(saved?.gallery ?? [])] };
    this.cy = Math.round(Math.max(this.rows.top + 215 + BH / 2, H * 0.44));
    this.standY = Math.min(this.cy + BH / 2 + 78, this.rows.bottom - 190);

    bakeCommon(this, H);
    ensureLookTextures(this);
    this.add.image(0, 0, sceneKey(H)).setOrigin(0).setDepth(0);
    addLampGlow(this, 90, this.cy - BH / 2 - 10, 0xffa646, 300, { depth: 1, alpha: 0.4 });
    this.chips = this.add.particles(0, 0, KEYS.flake, {
      speedX: { min: -220, max: 220 }, speedY: { min: -320, max: -60 }, gravityY: 800, lifespan: 700, scale: { start: 0.6, end: 0.1 },
      tint: [0xdff6ff, 0x9fe0ff, 0xffffff], emitting: false,
    }).setDepth(D.fx);
    this.twinkle = this.add.particles(0, 0, KEYS.flake, {
      speed: { min: 10, max: 60 }, lifespan: 700, scale: { start: 0.7, end: 0 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD', emitting: false,
    }).setDepth(D.fx);
    this.chisel = this.add.image(0, 0, KEYS.chisel).setOrigin(35 / 70, 168 / 170).setDepth(D.chisel).setVisible(false);
    this.pctPill = pill(this, this.rows.right - 70, this.rows.top + 38, '0%', undefined, { icon: '🧊', width: 140 });
    this.pctPill.setVisible(false);
    addSnowStreaks(this);
    applyCinematicLook(this);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => { if (!(over && over.length)) this.onDown(p.x, p.y); });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) this.onMove(p.x, p.y); });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onUp(p.x, p.y));

    const pre = q.get('sculptDesign') as Design | null;
    if (pre && DESIGNS.some((d) => d.id === pre)) this.startDesign(pre);
    else this.buildPicker();
  }

  // ── picker ───────────────────────────────────────────────────────────────────────────────────
  private buildPicker(): void {
    this.setHint(this.tt('pick'));
    const done = store.chore('icesculpt').timesDone, cw = 290, ch = 200, y0 = this.rows.top + 330;
    DESIGNS.forEach((d, i) => {
      const x = W / 2 + (i % 2 ? 1 : -1) * 160, y = y0 + Math.floor(i / 2) * (ch + 16), locked = done < d.unlock;
      const g = this.add.graphics().setDepth(2010);
      g.fillStyle(0x0a1a3a, 0.5); g.fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 36);
      g.lineStyle(3, locked ? 0x6d86b4 : 0xbfe8ff, locked ? 0.4 : 0.85); g.strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 36);
      bakePreview(this, d.id);
      const im = this.add.image(x, y - 18, previewKey(d.id)).setDepth(2011).setScale(locked ? 0.8 : 0.9).setAlpha(locked ? 0.28 : 1);
      if (locked) im.setTint(0x9fb6e0);
      const label = locked ? `🔒 ${this.tt('locked')}` : this.tt('d.' + d.id);
      const tx = this.add.text(x, y + ch / 2 - 34, label, { fontFamily: FONT_UI, fontSize: locked ? '24px' : '34px', fontStyle: 'bold', color: hex(locked ? 0xa9bbdc : FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5).setDepth(2012);
      const parts: Phaser.GameObjects.GameObject[] = [g, im, tx];
      if (!locked) {
        const z = this.add.zone(x, y, cw, ch).setInteractive().setDepth(2013);
        z.on('pointerdown', () => { if (this.st === 'pick') { this.sfx('pop'); this.juice.pop(im, 0.2); this.startDesign(d.id); } });
        parts.push(z);
        this.tweens.add({ targets: im, y: im.y - 5, duration: 1400 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.cards.push({ id: d.id, x, y, locked, parts });
    });
  }

  private startDesign(d: Design): void {
    this.design = d;
    this.cards.forEach((c) => c.parts.forEach((o) => o.destroy())); this.cards = [];
    const { cx, cy } = this;
    this.pts = outline(d).map((p) => ({ x: cx + p.x, y: cy + p.y }));
    this.covered = new Uint8Array(this.pts.length); this.coveredN = 0;
    bakeDesign(this, d);
    // block + shadow
    const sh = this.add.graphics().setDepth(1);
    sh.fillStyle(0x16224e, 0.35); sh.fillEllipse(cx, cy + BH / 2 + 8, BW + 40, 70);
    this.blockImg = this.add.image(-BW / 2, -BH / 2, KEYS.block).setOrigin(0);
    this.inImg = this.add.image(-BW / 2, -BH / 2, inKey(d)).setOrigin(0).setVisible(false);
    this.shine = this.add.image(-BW / 2, -BH / 2, inKey(d)).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setVisible(false);
    this.litImg = this.add.image(-BW / 2, -BH / 2, inKey(d)).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setVisible(false);
    this.sheenDraw = makeSheen(this, d);
    this.sheenImg = this.add.image(-BW / 2, -BH / 2, KEYS.sheen).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setVisible(false);
    this.sc = this.add.container(cx, cy, [this.blockImg, this.inImg, this.shine, this.litImg, this.sheenImg]).setDepth(D.block);
    this.sc.setScale(0.9).setAlpha(0);
    this.tweens.add({ targets: this.sc, scale: 1, alpha: 1, duration: 420, ease: 'Back.easeOut' });
    // outline layers
    this.grooveG = this.add.graphics().setDepth(6);
    this.lightG = this.add.graphics().setDepth(6.1);
    this.dotsG = this.add.graphics().setDepth(6.2);
    this.flashG = this.add.graphics().setDepth(6.3);
    this.tweens.add({ targets: this.dotsG, alpha: 0.6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.st = 'trace';
    this.pctPill.setVisible(true).setLabel('0%');
    this.setHint(this.tt('trace'));
    this.sfx('whoosh', { pitch: 1.1, volume: 0.5 });
  }

  // ── input ────────────────────────────────────────────────────────────────────────────────────
  private onDown(x: number, y: number): void {
    if (this.st === 'trace') {
      if (Math.abs(x - this.cx) > BW / 2 + 50 || Math.abs(y - this.cy) > BH / 2 + 50) return;
      this.down = true; this.tx = x; this.ty = y; this.chx = x; this.chy = y; this.chActive = true; this.lastCut = null;
      this.chisel.setVisible(true).setAlpha(1).setPosition(x, y);
      this.sample(x, y);
    } else if (this.st === 'polish') { this.down = true; this.hasLast = false; this.rub(x, y); }
    else if (this.st === 'place') {
      if (Math.hypot(x - this.sc.x, y - this.sc.y) < 260) { this.tweens.killTweensOf(this.sc); this.dragging = true; this.dgx = x - this.sc.x; this.dgy = y - this.sc.y; this.dragMoved = 0; this.sfx('tap', { pitch: 1.2, volume: 0.4 }); }
    }
  }
  private onMove(x: number, y: number): void {
    if (this.st === 'trace' && this.down) { this.tx = x; this.ty = y; }
    else if (this.st === 'polish' && this.down) this.rub(x, y);
    else if (this.st === 'place' && this.dragging) {
      this.dragMoved += Math.abs(x - this.dgx - this.sc.x) + Math.abs(y - this.dgy - this.sc.y);
      this.sc.setPosition(x - this.dgx, y - this.dgy);
    }
  }
  private onUp(x: number, y: number): void {
    if (this.st === 'trace' && this.down) {
      this.tx = x; this.ty = y; this.advance(0, true); this.down = false; this.chActive = false; this.lastCut = null;
      this.tweens.add({ targets: this.chisel, alpha: 0, duration: 220 });
    } else if (this.st === 'polish') { this.down = false; this.hasLast = false; }
    else if (this.st === 'place' && this.dragging) {
      this.dragging = false;
      const near = Math.hypot(this.sc.x - this.tgt.x, this.sc.y - this.tgt.y) < 150;
      if (near || this.dragMoved < 14) this.seat();
      else this.tweens.add({ targets: this.sc, x: this.cx, y: this.cy, duration: 260, ease: 'Back.easeOut' });
    }
  }

  // ── tracing ──────────────────────────────────────────────────────────────────────────────────
  private advance(dt: number, flush: boolean): void {
    const k = flush ? 1 : 1 - Math.exp(-dt / (this.fast ? 22 : 55));
    const nx = this.chx + (this.tx - this.chx) * k, ny = this.chy + (this.ty - this.chy) * k;
    const d = Math.hypot(nx - this.chx, ny - this.chy);
    if (d > 0.5) {
      const n = Math.max(1, Math.ceil(d / 6));
      for (let i = 1; i <= n; i++) this.sample(this.chx + ((nx - this.chx) * i) / n, this.chy + ((ny - this.chy) * i) / n);
    }
    this.chx = nx; this.chy = ny;
    this.chisel.setPosition(nx, ny + Math.sin(this.time.now / 70) * 1.5).setAngle(24 + Phaser.Math.Clamp((this.tx - nx) * 0.2, -10, 10));
  }

  private sample(px: number, py: number): void {
    if (this.st !== 'trace') return;
    let best = 1e9, bi = 0;
    for (let i = 0; i < this.pts.length; i++) { const d = Math.hypot(this.pts[i].x - px, this.pts[i].y - py); if (d < best) { best = d; bi = i; } }
    if (best > this.tol) { this.off++; this.lastCut = null; return; }
    this.on++;
    const r = this.tol * 0.9;
    for (let i = 0; i < this.pts.length; i++) if (!this.covered[i] && Math.hypot(this.pts[i].x - px, this.pts[i].y - py) <= r) { this.covered[i] = 1; this.coveredN++; this.dotsDirty = true; }
    // the cut hugs the line (magnet), the finger may wobble
    const near = this.pts[bi], sx = px + (near.x - px) * 0.7, sy = py + (near.y - py) * 0.7;
    if (this.lastCut && Math.hypot(sx - this.lastCut.x, sy - this.lastCut.y) < this.tol * 2) {
      this.grooveG.lineStyle(10, 0x0b3a78, 0.55); this.grooveG.lineBetween(this.lastCut.x + 1, this.lastCut.y + 2, sx + 1, sy + 2);
      this.lightG.lineStyle(4, 0xf2fcff, 0.95); this.lightG.lineBetween(this.lastCut.x, this.lastCut.y, sx, sy);
      this.travel += Math.hypot(sx - this.lastCut.x, sy - this.lastCut.y);
    }
    this.lastCut = { x: sx, y: sy };
    if (this.travel > 14) { this.travel = 0; this.chips.explode(Phaser.Math.Between(1, 3), sx, sy); }
    if (this.time.now - this.sndT > 105) { this.sndT = this.time.now; this.sfx('clink', { pitch: 0.8 + this.coveredN / this.pts.length * 0.7 + Math.random() * 0.15, volume: 0.35 }); }
    if (this.coveredN / this.pts.length >= this.need) this.startCrumble();
  }

  private drawDots(): void {
    const g = this.dotsG; g.clear();
    for (let i = 0; i < this.pts.length; i += 3) {
      if (this.covered[i] && this.covered[Math.min(this.pts.length - 1, i + 1)]) continue;
      g.fillStyle(0xbfeaff, 0.22); g.fillCircle(this.pts[i].x, this.pts[i].y, 8);
      g.fillStyle(0xffffff, 0.95); g.fillCircle(this.pts[i].x, this.pts[i].y, 3.6);
    }
  }

  // ── crumble ──────────────────────────────────────────────────────────────────────────────────
  private startCrumble(): void {
    this.st = 'crumble'; this.down = false; this.chActive = false;
    this.setHint(this.tt('cracked'));
    this.tweens.add({ targets: this.chisel, alpha: 0, duration: 200 });
    this.tweens.add({ targets: this.dotsG, alpha: 0, duration: 250 });
    this.pctPill.setLabel('100%');
    // the whole outline flashes, then cracks
    const f = this.flashG; f.clear(); f.lineStyle(8, 0xffffff, 1); f.beginPath(); this.pts.forEach((p, i) => (i ? f.lineTo(p.x, p.y) : f.moveTo(p.x, p.y))); f.closePath(); f.strokePath();
    f.alpha = 0; this.tweens.add({ targets: f, alpha: 1, duration: 160, yoyo: true, repeat: 1 });
    this.sfx('clink', { pitch: 1.6 }); this.cameras.main.shake(260, 0.004);
    this.time.delayedCall(this.fast ? 250 : 520, () => this.crumble());
  }
  private crumble(): void {
    const { cx, cy } = this, poly = outline(this.design), cols = 6, rows = 7, tw = BW / cols, th = BH / rows;
    this.blockImg.setVisible(false); this.inImg.setVisible(true);
    this.tweens.add({ targets: this.flashG, alpha: 0, duration: 400 });
    let first = true;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let all = true;
      for (let i = 0; i < 6 && all; i++) for (let j = 0; j < 6 && all; j++) if (!inside(poly, c * tw + ((i + 0.5) * tw) / 6 - BW / 2, r * th + ((j + 0.5) * th) / 6 - BH / 2)) all = false;
      if (all) continue;
      const tcx = c * tw + tw / 2, tcy = r * th + th / 2;
      const t = this.add.image(cx - BW / 2 + tcx, cy - BH / 2 + tcy, outKey(this.design)).setOrigin(tcx / BW, tcy / BH).setCrop(c * tw, r * th, tw, th).setDepth(D.tile);
      this.tilesN++;
      const away = Math.atan2(tcy - BH / 2, tcx - BW / 2);
      const delay = (this.fast ? 0.4 : 1) * (Phaser.Math.Between(0, 360) + (rows - r) * 28), dur = Phaser.Math.Between(650, 950);
      this.tweens.add({ targets: t, x: t.x + Math.cos(away) * 50 + Phaser.Math.Between(-40, 40), y: t.y + Phaser.Math.Between(760, 1000), angle: Phaser.Math.Between(-150, 150), duration: dur, delay, ease: 'Quad.easeIn',
        onStart: () => {
          this.chips.explode(5, t.x, t.y);
          if (first || Math.random() < 0.3) { this.sfx(first ? 'crunch' : 'clink', { pitch: 0.7 + Math.random() * 0.5, volume: 0.6 }); first = false; }
        },
        onComplete: () => { t.destroy(); if (++this.crumbled >= this.tilesN) this.endCrumble(); } });
      this.tweens.add({ targets: t, alpha: 0, duration: 260, delay: delay + dur - 260 });
    }
    this.cameras.main.shake(this.fast ? 300 : 700, 0.003);
    this.sfx('thud', { pitch: 0.7 });
  }
  private endCrumble(): void {
    if (this.st !== 'crumble') return;
    this.st = 'polish'; this.sfx('chime', { pitch: 0.9 });
    this.grooveG.setVisible(false); this.lightG.setVisible(false); this.dotsG.setVisible(false); this.flashG.setVisible(false);
    this.shine.setVisible(true); this.juice.pop(this.sc, 0.05);
    // polish grid over the shape
    const poly = outline(this.design), gx = Math.ceil(BW / CELL), gy = Math.ceil(BH / CELL);
    this.polCells = new Float32Array(gx * gy); this.polValid = [];
    for (let y = 0; y < gy; y++) for (let x = 0; x < gx; x++) if (inside(poly, x * CELL + CELL / 2 - BW / 2, y * CELL + CELL / 2 - BH / 2)) this.polValid.push(y * gx + x);
    this.pctPill.setLabel('0%'); this.setHint(this.tt('polish'));
  }

  // ── polish ───────────────────────────────────────────────────────────────────────────────────
  private rub(x: number, y: number): void {
    if (this.polDone) return;
    if (this.hasLast) {
      const d = Math.hypot(x - this.lastPx, y - this.lastPy);
      if (d < 3) return;
      const n = Math.max(1, Math.ceil(d / (this.polR * 0.5)));
      for (let i = 1; i <= n; i++) this.polStamp(this.lastPx + ((x - this.lastPx) * i) / n, this.lastPy + ((y - this.lastPy) * i) / n);
    } else this.polStamp(x, y);
    this.lastPx = x; this.lastPy = y; this.hasLast = true;
    if (this.time.now - this.sndT > 150) {
      this.sndT = this.time.now;
      this.sfx('sparkle', { pitch: 0.9 + this.polPct * 0.8, volume: 0.25 });
      if (this.polValid.length) this.twinkle.explode(3, x + Phaser.Math.Between(-20, 20), y + Phaser.Math.Between(-20, 20));
    }
  }
  private polStamp(wx: number, wy: number): void {
    const lx = wx - (this.sc.x - BW / 2), ly = wy - (this.sc.y - BH / 2), R = this.polR, gx = Math.ceil(BW / CELL), gy = Math.ceil(BH / CELL);
    const x0 = Math.max(0, Math.floor((lx - R) / CELL)), x1 = Math.min(gx - 1, Math.floor((lx + R) / CELL));
    const y0 = Math.max(0, Math.floor((ly - R) / CELL)), y1 = Math.min(gy - 1, Math.floor((ly + R) / CELL));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const d = Math.hypot(x * CELL + CELL / 2 - lx, y * CELL + CELL / 2 - ly);
      if (d <= R) this.polCells[y * gx + x] = Math.min(1, this.polCells[y * gx + x] + (this.fast ? 0.7 : 0.28) * (1 - d / (R * 1.5)));
    }
  }
  private finishPolish(): void {
    this.polDone = true; this.down = false;
    this.setHint('');
    this.sheenImg.setVisible(true).setAlpha(1);
    this.sfx('whoosh', { pitch: 1.4 }); this.sfx('chime', { pitch: 1.2 });
    const o = { t: 0 };
    this.tweens.add({ targets: o, t: 1, duration: 850, ease: 'Sine.easeInOut', onUpdate: () => this.sheenDraw(o.t),
      onComplete: () => { this.sheenImg.setVisible(false); this.showStand(); } });
    const poly = outline(this.design);
    for (let i = 0; i < 9; i++) { const p = poly[Math.floor(Math.random() * poly.length)]; this.time.delayedCall(i * 90, () => this.juice.sparkle(this.cx + p.x, this.cy + p.y, 0xdff6ff, 6)); }
    this.tweens.add({ targets: this.shine, alpha: 0.5, duration: 400 });
  }

  // ── stand + lanterns ─────────────────────────────────────────────────────────────────────────
  private showStand(): void {
    this.st = 'place';
    const { cx, standY } = this, b = bounds(this.design), k = 0.8;
    this.tgt = { x: cx, y: standY + 6 - b.maxY * k };
    this.stand = this.add.image(cx, standY + 40, KEYS.stand).setOrigin(0.5, STAND_TOP / STAND_H).setDepth(D.stand).setAlpha(0);
    this.tweens.add({ targets: this.stand, y: standY, alpha: 1, duration: 450, ease: 'Back.easeOut' });
    this.sfx('pop', { pitch: 0.9 });
    // gentle bob hint on the sculpture
    this.tweens.add({ targets: this.sc, y: this.cy - 6, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.setHint(this.tt('place'));
  }
  private seat(): void {
    if (this.st !== 'place') return;
    this.st = 'light'; this.dragging = false;
    this.tweens.killTweensOf(this.sc);
    this.setHint('');
    const k = 0.8;
    this.tweens.add({ targets: this.sc, x: this.tgt.x, y: this.tgt.y, scale: k, duration: 380, ease: 'Back.easeOut',
      onComplete: () => { this.sfx('thud', { pitch: 1.1 }); this.juice.puff(this.cx, this.standY, 0xffffff, 8); this.lightUp(); } });
    this.sfx('whoosh', { pitch: 1.1, volume: 0.5 });
  }
  private lightUp(): void {
    const { cx, standY } = this;
    this.litImg.setVisible(true);
    this.baseGlow = this.add.image(cx, standY + 10, LOOK_TEX.bloom).setDisplaySize(560, 420).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(D.stand + 0.2);
    this.tweens.add({ targets: this.baseGlow, alpha: 0.6, duration: 900 });
    this.tweens.add({ targets: this.litImg, alpha: 0.5, duration: 900 });
    const xs = [-200, -102, 0, 102, 200];
    xs.forEach((dx, i) => {
      const y = standY + (dx === 0 ? 118 : 100), body = this.add.image(cx + dx, y, KEYS.lantern).setOrigin(0.5, 1).setScale(dx === 0 ? 0.85 : 0.72).setDepth(D.sculpt + 1).setTint(0x7a7a96);
      const glow = [this.add.image(cx + dx, y - 38, LOOK_TEX.bloom).setDisplaySize(190, 190).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(D.sculpt + 2)];
      const L = { body, glow, on: 0 }; this.lanterns.push(L);
      this.time.delayedCall(i * (this.fast ? 90 : 240), () => {
        this.sfx('chime', { pitch: 0.8 + i * 0.16, volume: 0.5 }); this.juice.sparkle(cx + dx, y - 38, palAt(i), 8);
        this.tweens.add({ targets: L, on: 1, duration: 420 }); this.juice.pop(body, 0.15);
      });
    });
    this.litOn = 1; this.litT = 0;
    this.setHint(this.tt('lit'));
    // keep the sculpture twinkling while the lights cycle
    this.time.addEvent({ delay: 260, repeat: 14, callback: () => {
      const p = outline(this.design)[Phaser.Math.Between(0, outline(this.design).length - 1)];
      this.juice.sparkle(this.sc.x + p.x * 0.8, this.sc.y + p.y * 0.8, palAt(this.litT * 0.6), 3);
    } });
    this.time.delayedCall(this.fast ? 1500 : 4200, () => this.finish());
  }
  private finish(): void {
    if (this.st === 'end') return;
    this.st = 'end'; this.setHint('');
    const acc = this.on + this.off ? this.on / (this.on + this.off) : 1;
    this.hue = Math.floor(this.litT * 0.6) % PALETTE.length;
    this.book.made[this.design] = (this.book.made[this.design] ?? 0) + 1;
    this.book.gallery = [{ design: this.design, acc: Math.round(acc * 100) / 100, hue: this.hue }, ...this.book.gallery].slice(0, 8);
    store.setChoreState('icesculpt', this.book);
    this.sfx('success', { volume: 0.6 }); this.juice.sparkle(this.sc.x, this.sc.y, FOCAL.gold, 20);
    this.time.delayedCall(800, () => this.complete({ quality: Math.max(0.3, Math.min(1, acc)) }, this.book));
  }

  // ── frame ────────────────────────────────────────────────────────────────────────────────────
  update(time: number, delta: number): void {
    if (this.st === 'trace') {
      if (this.down && this.chActive) this.advance(delta, false);
      if (this.dotsDirty && time - this.dotsT > 80) { this.dotsDirty = false; this.dotsT = time; this.drawDots(); this.pctPill.setLabel(`${Math.min(100, Math.round((this.coveredN / this.pts.length / this.need) * 100))}%`); }
    } else if (this.st === 'polish' && !this.polDone) {
      let n = 0; for (const i of this.polValid) if (this.polCells[i] >= 0.7) n++;
      this.polPct = this.polValid.length ? n / this.polValid.length : 1;
      this.shine.setAlpha(Math.min(0.45, this.polPct * 0.5));
      this.pctPill.setLabel(`${Math.round(Math.min(1, this.polPct / (this.fast ? 0.55 : 0.85)) * 100)}%`);
      if (this.polPct >= (this.fast ? 0.55 : 0.85)) this.finishPolish();
    }
    if (this.litOn) {
      this.litT += delta / 1000 * 0.9;
      const col = palAt(this.litT);
      this.litImg.setTint(col); this.baseGlow.setTint(col);
      this.lanterns.forEach((l, i) => { const c = palAt(this.litT + i * 0.8); l.body.setTint(lerpC(0x7a7a96, c, l.on)); l.glow.forEach((g) => g.setTint(c).setAlpha(0.8 * l.on)); });
    }
    this.expose();
  }

  private expose(): void {
    const covered = this.pts.length ? this.coveredN / this.pts.length : 0;
    (window as unknown as { __icesculpt?: unknown }).__icesculpt = {
      state: this.st, done: this.st === 'end', H, fast: this.fast, design: this.design, tol: this.tol, need: this.need,
      block: { x: this.cx - BW / 2, y: this.cy - BH / 2, w: BW, h: BH }, outline: this.pts.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })),
      covered: Math.round(covered * 100) / 100, on: this.on, off: this.off, acc: this.on + this.off ? this.on / (this.on + this.off) : 1,
      cards: this.cards.map((c) => ({ id: c.id, x: c.x, y: c.y, locked: c.locked })),
      polish: { pct: Math.round(this.polPct * 100) / 100, x: this.cx, y: this.cy, R: this.polR },
      sculpt: this.sc ? { x: Math.round(this.sc.x), y: Math.round(this.sc.y) } : null, target: this.tgt, stand: { x: this.cx, y: this.standY },
      lit: this.litOn, made: this.book.made, gallery: this.book.gallery,
    };
  }
}
