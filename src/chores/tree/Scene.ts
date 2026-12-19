import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { audio } from '../../core/audio';
import { phase } from '../../core/clock';
import { drawPath, makeDraggable } from '../../core/input';
import { store } from '../../core/save';
import { EASE, FOCAL, FONT_UI, PALETTES, W, H, hex } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { addLampGlow, applyCinematicLook, LOOK_TEX, ensureLookTextures } from '../../core/look';
import { glossify } from './gloss';
import { BEAD_COLORS, drawBeads, drawTinsel, paintBox, paintRoom, paintSmall, paintTexture, paintTree, strandPts, TREE_RES, type RoomLayout } from './art';
import {
  anchors, drapeStroke, fromNorm, goalMet, GOAL_ORNAMENTS, lightRows, quality, silhouette, strandLengthOnTree, toNorm,
  type Anchor, type Box, type Pt, type TreeDeco,
} from './geom';
import { allItems, availableToppers, boxOrnaments, itemFor, type TreeItem } from './items';
import tinselUrl from './assets/tool_tinsel.svg?url';
import beadsUrl from './assets/tool_beads.svg?url';

type Img = Phaser.GameObjects.Image;
type Tool = 'tinsel' | 'garland';
type Step = 'ornaments' | 'tinsel' | 'garland' | 'topper' | 'lights' | 'ready' | 'done';

/** SVGs are rasterized at 2× → shown at half scale (× tree scale). */
const TEX = 0.5;
/** Thread between branch and ornament loop, in texture px. */
const THREAD = 24;
const LIFT = 50;
const MAX_STRANDS = 4;
const COLS = 5;
const PER_PAGE = COLS * 2;
const BULB_COLORS = [0xff5a5f, 0xffcf4a, 0x5fd38a, 0x5aa8ff, 0xff8ad8, 0xffa24a];
const DEPTH = { room: -90, dim: -50, roomGlow: -40, tree: 100, treeGlow: 95, box: 150, strands: 370, bulbs: 380, glows: 381, orn: 400, boxFront: 410, topper: 420, plug: 430 };

interface Slot { item: TreeItem; x: number; y: number; count: number; top: Orn | null; ghost: Img; badge: Phaser.GameObjects.Text; page: number }
interface Orn { item: TreeItem; img: Img; thread: Img; slot: Slot; hung: boolean; anchor: number; sway?: Phaser.Tweens.Tween }
interface Topper { item: TreeItem; img: Img; x: number; y: number; onTip: boolean }

/**
 * TREE — decorate the fir in the tree room (sandbox with a gentle goal):
 * ornaments from the box → branch tips, tinsel & bead garland drawn across, topper on the tip, plug in the lights.
 * Everything is saved to save.tree continuously (normalized to the tree box, see geom.ts).
 */
export default class TreeScene extends ChoreScene {
  private box!: Box;
  private L!: RoomLayout;
  private ks = 1;
  private inside!: (x: number, y: number) => boolean;
  private anchors: Anchor[] = [];
  private used = new Map<number, Orn>();
  private slots: Slot[] = [];
  private orns: Orn[] = [];
  private page = 0;
  private pages = 1;
  private pageBtns: Pill[] = [];
  private toppers: Topper[] = [];
  private tip = { x: 0, y: 0 };
  private tinsel: Pt[][] = [];
  private garland: Pt[][] = [];
  private lightsOn = false;
  private tool: Tool | null = null;
  private toolImgs: Record<Tool, Img> = {} as Record<Tool, Img>;
  private toolGlow!: Img;
  private preview!: Phaser.GameObjects.Graphics;
  private strandsImg?: Img;
  private strandRect = { x: 0, y: 0, w: 0, h: 0 };
  private glints: Img[] = [];
  private bulbs: { img: Img; glow: Img; halo: Img; color: number }[] = [];
  private dim!: Phaser.GameObjects.Rectangle;
  private treeImg!: Img;
  private treeGlow!: Img;
  private plug!: Img;
  private wire!: Phaser.GameObjects.Graphics;
  private marker!: Img;
  private donePill!: Pill;
  private redoPill!: Pill;
  private undoPill!: Pill;
  private redoArmed = false;
  private redoTimer?: Phaser.Time.TimerEvent;
  private dirty = false;
  private lastHint = '';
  private step: Step = 'ornaments';
  private lightT = 0;

  constructor() { super('tree'); }

  preload(): void {
    for (const it of allItems()) if (!this.textures.exists(it.texture)) this.load.svg(it.texture, it.url, { scale: 2 });
    this.load.svg('tree.tool.tinsel', tinselUrl, { scale: 2 });
    this.load.svg('tree.tool.beads', beadsUrl, { scale: 2 });
  }

  protected build(): void {
    const ph0 = phase();
    audio.playMusic('hub');
    Object.assign(this, {
      used: new Map(), slots: [], orns: [], page: 0, pages: 1, pageBtns: [], toppers: [], tinsel: [], garland: [], lightsOn: false,
      tool: null, glints: [], bulbs: [], redoArmed: false, strandsImg: undefined, redoTimer: undefined, toolImgs: {}, dirty: false, lastHint: '', step: 'ornaments', lightT: 0,
    });
    for (const it of allItems()) glossify(this, it.texture);
    this.layout();
    this.drawScenery();
    this.buildLights();
    this.buildBox();
    this.buildToppers();
    this.buildTools();
    this.buildPlug();
    this.buildUi();
    this.restore();

    this.preview = this.add.graphics().setDepth(DEPTH.strands + 1);
    this.marker = this.add.image(0, 0, 'glow').setTint(0xfff1c0).setBlendMode(Phaser.BlendModes.ADD).setScale(0.55).setAlpha(0).setDepth(DEPTH.orn - 2);
    this.tweens.add({ targets: this.marker, scale: 0.7, duration: 600, yoyo: true, repeat: -1, ease: EASE.soft });

    const zr = { x: this.box.x0 - 30, y: this.box.y0 - 10, w: this.box.w + 60, h: this.box.h + 30 };
    drawPath(this, zr, (pts) => this.finishStrand(pts), (pts) => this.previewStrand(pts), 5);

    const onUpdate = (_t: number, dt: number) => this.tick(dt);
    this.events.on('update', onUpdate);
    this.events.once('shutdown', () => this.events.off('update', onUpdate));
    this.refresh(false);
    // painterly finish: warm lamp bloom top-centre, cinematic grade + grain
    addLampGlow(this, W / 2, 20, FOCAL.warmWindow, 520, { depth: DEPTH.roomGlow + 1, alpha: ph0 === 'day' ? 0.25 : 0.55 });
    applyCinematicLook(this, { grain: 0.2 });
  }

  // ───────────────────────── layout ─────────────────────────
  private layout(): void {
    const boxH = 250;
    const boxTop = H - 18 - boxH;
    const tierBottom = boxTop - 120;
    const tipY = this.rows.top + 292;
    const h = tierBottom - tipY;
    const w = Math.min(560, h * 0.8);
    this.box = { x0: W / 2 - w / 2, y0: tipY, w, h };
    this.ks = Phaser.Math.Clamp(w / 560, 0.72, 1);
    const winH = Math.max(170, h * 0.33);
    this.L = {
      box: this.box, floorY: tierBottom - 14, boxTop,
      win: { x: 40, y: tipY + 10, w: Math.min(200, W / 2 - 40 - w * 0.12), h: winH },
      shelf: { x0: Math.max(W / 2 + w * 0.2 + 10, 470), x1: W - 10, y: Math.round(tipY + h * 0.27) },
      socket: { x: W - 52, y: Math.round(tipY + h * 0.66) },
    };
    this.inside = silhouette(this.box);
    this.anchors = anchors(this.box);
    this.tip = { x: W / 2, y: tipY + 30 * this.ks };
  }

  private drawScenery(): void {
    const ph = phase();
    const roomKey = `tree.room.${ph}.${H}.${this.box.y0}`;
    paintRoom(this, roomKey, this.L, ph);
    this.add.image(0, 0, roomKey).setOrigin(0, 0).setDepth(DEPTH.room);
    // snow falling behind the window glass (spawns at the top, dies before the sill)
    const win = this.L.win, fall = 50, pal = PALETTES[ph];
    const snow = this.add.particles(0, 0, 'dot', {
      x: { min: win.x + 4, max: win.x + win.w - 4 }, y: win.y + 4,
      speedY: { min: fall * 0.8, max: fall }, speedX: { min: -5, max: 5 },
      scale: { min: 0.1, max: 0.26 }, alpha: { min: 0.6, max: 0.95 },
      lifespan: ((win.h - 12) / fall) * 1000, frequency: 280, tint: pal.snowTint,
    }).setDepth(DEPTH.room + 1);
    snow.fastForward(6000);
    // warm ceiling lamp + glow around the tree (stronger when the lights are on)
    this.add.image(W / 2, -40, 'glow').setScale(6, 4).setTint(FOCAL.warmWindow).setAlpha(ph === 'day' ? 0.15 : 0.32).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.roomGlow);
    this.dim = this.add.rectangle(W / 2, H / 2, W, H, FOCAL.ink, 0).setDepth(DEPTH.dim);
    this.treeGlow = this.add.image(W / 2, this.box.y0 + this.box.h * 0.55, 'glow').setScale(this.box.w / 50, this.box.h / 48)
      .setTint(0xffc06a).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD).setDepth(DEPTH.treeGlow);

    const tk = `tree.fir.${Math.round(this.box.w)}.${Math.round(this.box.h)}`;
    const R = paintTree(this, tk, this.box, this.L.boxTop);
    this.treeImg = this.add.image(R.x, R.y, tk).setOrigin(0, 0).setScale(1 / TREE_RES).setDepth(DEPTH.tree);
    paintSmall(this);

    // strands layer (re-painted when tinsel / beads change)
    this.strandRect = { x: this.box.x0 - 40, y: this.box.y0 - 20, w: this.box.w + 80, h: this.box.h + 90 };
    this.repaintStrands();
  }

  // ───────────────────────── electric garland ─────────────────────────
  private buildLights(): void {
    let i = 0;
    for (const row of lightRows()) {
      for (const p of row) {
        const q = fromNorm(this.box, p.x, p.y);
        if (!this.inside(q.x, q.y - 4)) continue;
        const color = BULB_COLORS[i++ % BULB_COLORS.length];
        const img = this.add.image(q.x, q.y + 2, 'tree.bulb').setOrigin(0.5, 0.15).setScale(0.36 * (0.8 + this.ks * 0.2))
          .setAngle(Phaser.Math.Between(-25, 25)).setDepth(DEPTH.bulbs);
        const glow = this.add.image(q.x, q.y + 8, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD).setScale(0.42).setAlpha(0).setDepth(DEPTH.glows);
        ensureLookTextures(this);
        const halo = this.add.image(q.x, q.y + 8, LOOK_TEX.bloom).setDisplaySize(70, 70).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(DEPTH.glows);
        this.bulbs.push({ img, glow, halo, color });
      }
    }
    this.applyLights(false);
  }

  private applyLights(animate: boolean): void {
    const on = this.lightsOn;
    this.bulbs.forEach((b, i) => {
      const set = () => { b.img.setTint(on ? b.color : Phaser.Display.Color.ValueToColor(b.color).darken(45).color); b.glow.setVisible(on); b.halo.setVisible(on); };
      if (animate && on) this.time.delayedCall(i * 22, () => { set(); b.glow.setAlpha(0.9); b.halo.setAlpha(0.5); });
      else set();
    });
    const ph = phase();
    const dimA = on ? (ph === 'day' ? 0.22 : 0.32) : 0;
    const treeTint = on ? 0xd9dce8 : 0xffffff;
    if (animate) {
      this.tweens.add({ targets: this.dim, fillAlpha: dimA, duration: 900, ease: EASE.soft });
      this.tweens.add({ targets: this.treeGlow, alpha: on ? 0.28 : 0, duration: 900, ease: EASE.soft });
    } else { this.dim.fillAlpha = dimA; this.treeGlow.setAlpha(on ? 0.28 : 0); }
    this.treeImg.setTint(treeTint);
  }

  private buildPlug(): void {
    const s = this.L.socket;
    this.wire = this.add.graphics().setDepth(DEPTH.tree - 1);
    this.plug = this.add.image(s.x, s.y, 'tree.plug').setScale(0.5 * 1.3).setDepth(DEPTH.plug);
    const zone = this.add.zone(s.x - 6, s.y + 50, 120, 190).setDepth(DEPTH.plug + 1).setInteractive({ useHandCursor: true });
    zone.on('pointerdown', () => { this.tweens.killTweensOf(this.plug); this.plug.setScale(0.62); });
    zone.on('pointerup', () => this.toggleLights());
    this.placePlug(false);
  }

  private placePlug(animate: boolean): void {
    const s = this.L.socket;
    const on = this.lightsOn;
    const to = on ? { x: s.x, y: s.y + 6, angle: 0 } : { x: s.x - 16, y: s.y + 104, angle: -18 };
    const draw = () => {
      const g = this.wire;
      g.clear();
      const row = lightRows()[3];
      const e = row[0].x > row[row.length - 1].x ? row[0] : row[row.length - 1];
      const end = fromNorm(this.box, e.x, e.y);
      const px = this.plug.x, py = this.plug.y + 18;
      g.lineStyle(3, 0x23382c, 1);
      g.beginPath();
      g.moveTo(end.x, end.y);
      const steps = 16;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const x = end.x + (px - end.x) * t;
        const y = end.y + (py - end.y) * t + Math.sin(Math.PI * t) * 50;
        g.lineTo(x, y);
      }
      g.strokePath();
    };
    if (animate) this.tweens.add({ targets: this.plug, ...to, scale: 0.65, duration: 260, ease: EASE.out, onUpdate: draw, onComplete: draw });
    else { this.plug.setPosition(to.x, to.y).setAngle(to.angle); draw(); }
  }

  private toggleLights(): void {
    this.lightsOn = !this.lightsOn;
    this.sfx('plug');
    this.placePlug(true);
    if (this.lightsOn) {
      this.time.delayedCall(260, () => { this.sfx('magic'); this.juice.sparkle(this.L.socket.x, this.L.socket.y, FOCAL.gold, 8); });
    }
    this.applyLights(true);
    this.changed();
  }

  // ───────────────────────── ornament box ─────────────────────────
  private buildBox(): void {
    const top = this.L.boxTop, bottom = H - 18;
    const x0 = 20, x1 = W - 20, divX = x1 - 160;
    paintBox(this, 'tree.boxBack', 'tree.boxFront', x0, x1, top, bottom, divX);
    this.add.image(x0 - 30, top - 40, 'tree.boxBack').setOrigin(0, 0).setDepth(DEPTH.box);
    this.add.image(x0, bottom - 40, 'tree.boxFront').setOrigin(0, 0).setDepth(DEPTH.boxFront);

    const saved = store.get().tree.ornaments.map((o) => o.itemId);
    const list = boxOrnaments();
    for (const id of saved) if (!list.some((i) => i.id === id)) { const it = itemFor(id); if (it && it.kind === 'ornament') list.push(it); }
    this.pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
    const cellW = (divX - x0 - 20) / COLS;
    list.forEach((item, i) => {
      const page = Math.floor(i / PER_PAGE), k = i % PER_PAGE;
      const x = x0 + 10 + cellW * (k % COLS + 0.5), y = top + (k < COLS ? 74 : 178);
      const ghost = this.add.image(x, y, item.texture).setScale(this.boxScale(item) * 0.9).setTint(0x5a3d22).setTintMode(Phaser.TintModes.FILL).setAlpha(0.35).setDepth(DEPTH.box + 1).setVisible(false);
      const badge = this.add.text(x + cellW * 0.32, y + 28, '', {
        fontFamily: FONT_UI, fontSize: '22px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(0x5a3d22), strokeThickness: 5,
      }).setOrigin(0.5).setDepth(DEPTH.boxFront + 1);
      const slot: Slot = { item, x, y, count: item.copies, top: null, ghost, badge, page };
      this.slots.push(slot);
    });
    // how many copies are already on the tree
    for (const id of saved) { const s = this.slots.find((q) => q.item.id === id); if (s) s.count = Math.max(0, s.count - 1); }
    for (const s of this.slots) this.refillSlot(s, false);

    if (this.pages > 1) {
      const y = top - 34;
      this.pageBtns = [
        pill(this, x0 + 50, y, '', () => this.setPage(this.page - 1), { icon: '‹', width: 76, height: 64, fontSize: 40 }),
        pill(this, divX - 50, y, '', () => this.setPage(this.page + 1), { icon: '›', width: 76, height: 64, fontSize: 40 }),
      ];
    }
    this.setPage(0);
  }

  private setPage(p: number): void {
    this.page = (p + this.pages) % this.pages;
    for (const s of this.slots) {
      const vis = s.page === this.page;
      s.top?.img.setVisible(vis);
      if (s.top?.img.input) s.top.img.input.enabled = vis;
      s.ghost.setVisible(vis && !s.top);
      s.badge.setVisible(vis);
    }
    this.pageBtns.forEach((b) => b.setVisible(this.pages > 1));
    this.syncDebug();
  }

  private boxScale(item: TreeItem): number {
    const f = this.textures.getFrame(item.texture);
    const hs = TEX * this.ks;
    if (!f) return hs;
    return Math.min(hs, 84 / f.width, 96 / f.height);
  }

  private hungScale(): number { return TEX * this.ks; }

  /** Offset from the pivot (hook / clip) to the visual centre at a given scale. */
  private centerOff(item: TreeItem, scale: number): number {
    const f = this.textures.getFrame(item.texture);
    const th = f ? f.height : 200;
    return item.mount === 'hang' ? (THREAD + th / 2) * scale : -(th / 2) * scale;
  }

  private refillSlot(s: Slot, animate: boolean): void {
    if (!s.top && s.count > 0) {
      const o = this.makeOrn(s);
      s.top = o;
      if (animate) { const sc = o.img.scale; o.img.setScale(sc * 0.4); this.tweens.add({ targets: o.img, scale: sc, duration: 300, ease: EASE.pop }); }
    }
    const vis = s.page === this.page;
    s.ghost.setVisible(vis && !s.top);
    s.top?.img.setVisible(vis);
    s.badge.setText(s.count > 1 ? `×${s.count}` : '');
  }

  private makeOrn(slot: Slot): Orn {
    const item = slot.item;
    const sc = this.boxScale(item);
    const img = this.add.image(slot.x, slot.y - this.centerOff(item, sc), item.texture).setScale(sc).setDepth(DEPTH.orn);
    const f = img.frame;
    if (item.mount === 'hang') img.setOrigin(0.5, -THREAD / f.height); else img.setOrigin(0.5, 1);
    // generous hit area (≥ 100 display units at the hung size)
    const min = 100 / this.hungScale();
    const pw = Math.max(f.width, min), ph = Math.max(f.height, min);
    img.setInteractive(new Phaser.Geom.Rectangle(-(pw - f.width) / 2, -(ph - f.height) / 2, pw, ph), Phaser.Geom.Rectangle.Contains);
    const thread = this.add.image(0, 0, 'px').setOrigin(0.5, 0).setTint(0xdcc58a).setDisplaySize(1.6, THREAD * this.hungScale() + 2).setDepth(DEPTH.orn - 1).setVisible(false);
    const o: Orn = { item, img, thread, slot, hung: false, anchor: -1 };
    this.orns.push(o);
    makeDraggable(this, img, {
      liftY: LIFT,
      onPick: () => this.pickOrn(o),
      onMove: (x, y) => this.showMarker(x, y),
      onDrop: (x, y) => { this.dropOrn(o, x, y); return true; },
    });
    return o;
  }

  private pickOrn(o: Orn): void {
    this.setTool(null);
    this.tweens.killTweensOf(o.img);
    o.sway?.stop(); o.sway = undefined;
    o.img.setAngle(0);
    o.thread.setVisible(false);
    if (o.hung && o.anchor >= 0) { this.used.delete(o.anchor); o.anchor = -1; }
    this.tweens.add({ targets: o.img, scale: this.hungScale() * 1.08, duration: 140, ease: EASE.out });
    this.sfx('pop', { volume: 0.5, pitch: 1.3 });
  }

  private nearestFree(x: number, y: number): number {
    let best = -1, bd = 135 * this.ks;
    this.anchors.forEach((a, i) => {
      if (this.used.has(i)) return;
      const d = Math.hypot(a.x - x, a.y - y);
      if (d < bd) { bd = d; best = i; }
    });
    return best;
  }

  private showMarker(x: number, y: number): void {
    const i = this.nearestFree(x, y);
    if (i < 0) { this.marker.setAlpha(0); return; }
    this.marker.setPosition(this.anchors[i].x, this.anchors[i].y).setAlpha(0.8);
  }

  private dropOrn(o: Orn, x: number, y: number): void {
    this.marker.setAlpha(0);
    this.tweens.killTweensOf(o.img);
    const i = this.nearestFree(x, y);
    const wasHung = o.hung;
    if (i >= 0) {
      if (!wasHung) {
        // taken from the box
        o.slot.count -= 1;
        o.slot.top = null;
        this.refillSlot(o.slot, true);
      }
      this.hang(o, i, true);
      this.changed();
      return;
    }
    if (!wasHung && this.inside(x, y + 30) && this.used.size >= this.anchors.length) this.say(this.tt('full'));
    this.returnToBox(o, true);
    if (wasHung) this.changed();
  }

  private hang(o: Orn, i: number, animate: boolean): void {
    const a = this.anchors[i];
    o.hung = true;
    o.anchor = i;
    this.used.set(i, o);
    const sc = this.hungScale();
    const y = a.y + (o.item.mount === 'clip' ? 8 : 0);
    o.thread.setPosition(a.x, y).setAngle(0);
    o.img.setDepth(DEPTH.orn + a.tier * 0.1);
    o.thread.setDepth(DEPTH.orn - 1);
    const settle = () => {
      o.thread.setVisible(o.item.mount === 'hang');
      this.time.delayedCall(Phaser.Math.Between(0, 900), () => {
        if (!o.hung || o.anchor !== i) return;
        o.sway = this.juice.sway(o.img, o.item.mount === 'hang' ? 4 : 1.6, Phaser.Math.Between(1700, 2400));
      });
    };
    if (animate) {
      this.tweens.add({ targets: o.img, x: a.x, y, scale: sc, angle: 0, duration: 220, ease: EASE.out, onComplete: settle });
      this.time.delayedCall(60, () => { o.img.setDepth(DEPTH.orn + a.tier * 0.1); });
      this.sfx('clink', { pitch: Phaser.Math.FloatBetween(0.9, 1.25), volume: 0.8 });
      this.time.delayedCall(180, () => this.juice.sparkle(a.x, y + 40 * this.ks, 0xfff1c0, 5));
    } else {
      o.img.setPosition(a.x, y).setScale(sc).setAngle(0);
      settle();
    }
  }

  private returnToBox(o: Orn, animate: boolean, delay = 0): void {
    const s = o.slot;
    const wasHung = o.hung;
    o.sway?.stop(); o.sway = undefined;
    if (o.anchor >= 0) this.used.delete(o.anchor);
    o.anchor = -1;
    o.hung = false;
    o.thread.setVisible(false);
    const sc = this.boxScale(o.item);
    const vis = s.page === this.page;
    const tx = vis ? s.x : (40 + (W - 200)) / 2, ty = (vis ? s.y : this.L.boxTop + 120) - this.centerOff(o.item, sc);
    // becomes the slot's displayed ornament, or merges into the stack
    const merge = wasHung && !!s.top && s.top !== o;
    if (wasHung) { s.count += 1; if (!s.top) s.top = o; }
    const finish = () => {
      if (merge) { o.img.destroy(); o.thread.destroy(); this.orns = this.orns.filter((q) => q !== o); }
      else { o.img.setDepth(DEPTH.orn); o.img.setVisible(vis); if (o.img.input) o.img.input.enabled = vis; }
      this.refillSlot(s, false);
      this.syncDebug();
    };
    if (animate) {
      this.tweens.add({ targets: o.img, x: tx, y: ty, scale: sc, angle: 0, delay, duration: 420, ease: 'Back.easeOut', onComplete: finish });
      this.time.delayedCall(delay, () => { this.sfx('paper', { volume: 0.5 }); o.img.setDepth(DEPTH.orn + 1); });
    } else { o.img.setPosition(tx, ty).setScale(sc).setAngle(0); finish(); }
  }

  // ───────────────────────── toppers ─────────────────────────
  private buildToppers(): void {
    const list = availableToppers();
    const saved = store.get().tree.topper;
    if (saved && !list.some((t) => t.id === saved)) { const it = itemFor(saved); if (it) list.push(it); }
    const s = this.L.shelf;
    const span = s.x1 - s.x0 - 30;
    const step = Math.min(78, span / list.length);
    list.forEach((item, i) => {
      const x = s.x0 + 15 + step * (i + 0.5), y = s.y + 2;
      const img = this.add.image(x, y, item.texture).setOrigin(0.5, 1).setDepth(DEPTH.topper);
      img.setScale(this.shelfScale(item, step));
      const f = img.frame, min = 110 / img.scale;
      const pw = Math.max(f.width, min), ph = Math.max(f.height, min);
      img.setInteractive(new Phaser.Geom.Rectangle(-(pw - f.width) / 2, -(ph - f.height) / 2, pw, ph), Phaser.Geom.Rectangle.Contains);
      const t: Topper = { item, img, x, y, onTip: false };
      this.toppers.push(t);
      img.on('pointerdown', () => this.setTool(null));
      makeDraggable(this, img, {
        liftY: LIFT,
        onPick: () => {
          this.tweens.killTweensOf(img);
          this.tweens.add({ targets: img, scale: this.topScale() * 1.06, duration: 140 });
          this.sfx('pop', { volume: 0.5, pitch: 1.2 });
          if (t.onTip) { t.onTip = false; }
        },
        onMove: (x2, y2) => this.marker.setPosition(this.tip.x, this.tip.y).setAlpha(Math.hypot(x2 - this.tip.x, y2 - this.tip.y) < 140 ? 0.9 : 0),
        onDrop: (x2, y2) => {
          this.marker.setAlpha(0);
          this.tweens.killTweensOf(img);
          if (Math.hypot(x2 - this.tip.x, y2 - this.tip.y) < 140) this.placeTopper(t, true);
          else { this.shelveTopper(t, true); this.changed(); }
          return true;
        },
      });
    });
    const cur = this.toppers.find((t) => t.item.id === saved);
    if (cur) this.placeTopper(cur, false);
  }

  private shelfScale(item: TreeItem, step: number): number {
    const f = this.textures.getFrame(item.texture);
    return Math.min(this.topScale() * 0.8, (step + 6) / f.width, 100 / f.height);
  }

  private topScale(): number { return TEX * this.ks * 0.95; }

  private placeTopper(t: Topper, animate: boolean): void {
    for (const o of this.toppers) if (o !== t && o.onTip) this.shelveTopper(o, animate);
    t.onTip = true;
    t.img.setDepth(DEPTH.topper);
    if (animate) {
      this.tweens.add({ targets: t.img, x: this.tip.x, y: this.tip.y, scale: this.topScale(), duration: 260, ease: EASE.out });
      this.sfx('bell', { volume: 0.7 });
      this.time.delayedCall(200, () => { this.juice.sparkle(this.tip.x, this.tip.y - 50 * this.ks, FOCAL.gold, 14); this.sfx('sparkle', { volume: 0.6 }); });
      this.changed();
    } else t.img.setPosition(this.tip.x, this.tip.y).setScale(this.topScale());
  }

  private shelveTopper(t: Topper, animate: boolean, delay = 0): void {
    t.onTip = false;
    const sc = this.shelfScale(t.item, Math.min(78, (this.L.shelf.x1 - this.L.shelf.x0 - 30) / this.toppers.length));
    if (animate) this.tweens.add({ targets: t.img, x: t.x, y: t.y, scale: sc, delay, duration: 420, ease: 'Back.easeOut' });
    else t.img.setPosition(t.x, t.y).setScale(sc);
  }

  // ───────────────────────── tinsel & beads ─────────────────────────
  private buildTools(): void {
    const x = W - 20 - 80, top = this.L.boxTop;
    this.toolGlow = this.add.image(x, top + 74, 'glow').setTint(0xfff1c0).setBlendMode(Phaser.BlendModes.ADD).setScale(1.4).setAlpha(0).setDepth(DEPTH.box + 1);
    const mk = (tool: Tool, key: string, y: number) => {
      const img = this.add.image(x, y, key).setScale(0.5).setDepth(DEPTH.orn - 5);
      img.setInteractive(new Phaser.Geom.Rectangle(-20, -20, img.frame.width + 40, img.frame.height + 40), Phaser.Geom.Rectangle.Contains);
      img.on('pointerdown', () => { this.tweens.killTweensOf(img); img.setScale(0.46); });
      img.on('pointerup', () => { this.setTool(this.tool === tool ? null : tool); });
      this.toolImgs[tool] = img;
    };
    mk('tinsel', 'tree.tool.tinsel', top + 72);
    mk('garland', 'tree.tool.beads', top + 176);
  }

  private setTool(tool: Tool | null): void {
    if (this.tool === tool) return;
    this.tool = tool;
    for (const k of ['tinsel', 'garland'] as Tool[]) {
      const img = this.toolImgs[k];
      this.tweens.killTweensOf(img);
      const on = k === tool;
      this.tweens.add({ targets: img, scale: on ? 0.6 : 0.5, y: (k === 'tinsel' ? this.L.boxTop + 72 : this.L.boxTop + 176) - (on ? 8 : 0), duration: 220, ease: EASE.pop });
    }
    if (tool) {
      this.toolGlow.setY(this.toolImgs[tool].y).setAlpha(0.7);
      this.sfx(tool === 'tinsel' ? 'sparkle' : 'clink', { volume: 0.6 });
    } else this.toolGlow.setAlpha(0);
    for (const o of this.orns) if (o.hung && o.img.input) o.img.input.enabled = !tool;
    this.undoPill?.setVisible(!!tool);
    this.refresh(false);
  }

  private previewStrand(pts: Pt[]): void {
    if (!this.tool) return;
    const g = this.preview;
    g.clear();
    g.lineStyle(this.tool === 'tinsel' ? 5 : 8, this.tool === 'tinsel' ? 0xe8eef6 : FOCAL.gold, 0.55);
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    g.strokePath();
    if (pts.length % 4 === 0) this.sfx(this.tool === 'tinsel' ? 'sparkle' : 'tick', { volume: 0.25, pitch: 1 + Math.random() * 0.3 });
  }

  private finishStrand(pts: Pt[]): void {
    this.preview.clear();
    const tool = this.tool;
    if (!tool) return;
    const list = tool === 'tinsel' ? this.tinsel : this.garland;
    if (list.length >= MAX_STRANDS) { this.say(this.tt('toolFull')); this.juice.wobble(this.toolImgs[tool]); this.sfx('wrong', { volume: 0.4 }); return; }
    const norm = drapeStroke(pts, this.box);
    if (strandLengthOnTree(norm, this.box, this.inside) < 70) { this.say(this.tt('toolMiss')); this.sfx('wrong', { volume: 0.35 }); return; }
    list.push(norm);
    this.repaintStrands();
    this.sfx(tool === 'tinsel' ? 'sparkle' : 'clink', { volume: 0.8 });
    const d = strandPts(norm, this.box).filter((p) => this.inside(p.x, p.y));
    for (let i = 0; i < d.length; i += Math.max(1, Math.floor(d.length / 4))) {
      const p = d[i];
      this.time.delayedCall(i * 6, () => this.juice.sparkle(p.x, p.y, tool === 'tinsel' ? 0xeaf2ff : FOCAL.gold, 4));
    }
    this.changed();
  }

  private undoStrand(): void {
    const tool = this.tool;
    if (!tool) return;
    const list = tool === 'tinsel' ? this.tinsel : this.garland;
    if (!list.length) { this.juice.wobble(this.undoPill); return; }
    list.pop();
    this.repaintStrands();
    this.sfx('paper', { volume: 0.6 });
    this.changed();
  }

  private repaintStrands(): void {
    const r = this.strandRect;
    paintTexture(this, 'tree.strands', r.x, r.y, r.w, r.h, TREE_RES, (c) => {
      this.tinsel.forEach((s, i) => drawTinsel(c, strandPts(s, this.box), this.inside, this.ks, 17 + i * 31));
      this.garland.forEach((s, i) => drawBeads(c, strandPts(s, this.box), this.inside, this.ks, i * 2));
    }, true);
    if (!this.strandsImg) this.strandsImg = this.add.image(r.x, r.y, 'tree.strands').setOrigin(0, 0).setScale(1 / TREE_RES).setDepth(DEPTH.strands);
    else this.strandsImg.setTexture('tree.strands');
    // twinkling glints on the tinsel / beads
    this.glints.forEach((g) => { this.tweens.killTweensOf(g); g.destroy(); });
    this.glints = [];
    const all = [...this.tinsel.map((s) => ({ s, c: 0xffffff })), ...this.garland.map((s) => ({ s, c: BEAD_COLORS[0] }))];
    for (const { s, c } of all) {
      const pts = strandPts(s, this.box).filter((p) => this.inside(p.x, p.y));
      for (let k = 0; k < Math.min(4, pts.length); k++) {
        const p = pts[Math.floor(((k + 0.5) / 4) * pts.length)];
        const g = this.add.image(p.x, p.y + 6, 'spark').setTint(c).setBlendMode(Phaser.BlendModes.ADD).setScale(0.5).setAlpha(0).setDepth(DEPTH.strands + 2);
        this.tweens.add({ targets: g, alpha: 0.9, scale: 0.7, duration: 500, yoyo: true, repeat: -1, repeatDelay: Phaser.Math.Between(1400, 3600), delay: Phaser.Math.Between(0, 3000), ease: EASE.soft });
        this.glints.push(g);
      }
    }
  }

  // ───────────────────────── UI / state ─────────────────────────
  private buildUi(): void {
    const y = this.rows.top + 38;
    this.donePill = pill(this, this.rows.right - 100, y, this.tt('done'), () => this.finish(), { icon: '✓', fill: FOCAL.pine, alpha: 1, width: 196 });
    this.redoPill = pill(this, this.rows.right - 320, y, this.tt('redo'), () => this.redo(), { icon: '↺', width: 220, fontSize: 26 });
    this.undoPill = pill(this, W - 100, this.L.boxTop - 40, '', () => this.undoStrand(), { icon: '↶', width: 96, height: 72, fontSize: 36 });
    this.donePill.setVisible(false);
    this.redoPill.setVisible(false);
    this.undoPill.setVisible(false);
  }

  private redo(): void {
    if (!this.redoArmed) {
      this.redoArmed = true;
      this.redoPill.setLabel(this.tt('sure'));
      this.juice.pop(this.redoPill, 0.08);
      this.redoTimer?.remove();
      this.redoTimer = this.time.delayedCall(3200, () => { this.redoArmed = false; this.redoPill.setLabel(this.tt('redo')); });
      return;
    }
    this.redoArmed = false;
    this.redoTimer?.remove();
    this.redoPill.setLabel(this.tt('redo'));
    this.setTool(null);
    const hung = this.orns.filter((o) => o.hung);
    hung.forEach((o, i) => this.returnToBox(o, true, i * 50));
    this.toppers.filter((t) => t.onTip).forEach((t) => this.shelveTopper(t, true));
    this.tinsel = []; this.garland = [];
    this.repaintStrands();
    if (this.lightsOn) { this.lightsOn = false; this.placePlug(true); this.applyLights(true); this.sfx('switch'); }
    this.sfx('whoosh', { volume: 0.5 });
    this.changed();
  }

  private finish(): void {
    if (!this.goal()) return;
    this.setTool(null);
    this.setStep('done');
    this.donePill.setVisible(false);
    this.redoPill.setVisible(false);
    this.juice.sparkle(W / 2, this.box.y0 + this.box.h * 0.4, FOCAL.gold, 18);
    this.complete({ quality: quality(this.deco()) });
  }

  private deco(): TreeDeco {
    const r4 = (n: number) => Math.round(n * 10000) / 10000;
    return {
      ornaments: this.orns.filter((o) => o.hung && o.anchor >= 0).map((o) => {
        const a = this.anchors[o.anchor];
        const n = toNorm(this.box, a.x, a.y);
        return { itemId: o.item.id, x: r4(n.x), y: r4(n.y) };
      }),
      tinsel: this.tinsel.map((s) => s.map((p) => ({ ...p }))),
      garland: this.garland.map((s) => s.map((p) => ({ ...p }))),
      topper: this.toppers.find((t) => t.onTip)?.item.id ?? null,
      lightsOn: this.lightsOn,
    };
  }

  private goal(): boolean { return goalMet(this.deco()); }

  /** Something changed: save, update hints / pills. */
  private changed(): void {
    this.dirty = true;
    const d = this.deco();
    store.update((s) => { s.tree = d; });
    this.refresh(true);
  }

  private restore(): void {
    const t = store.get().tree;
    this.tinsel = (t.tinsel ?? []).map((s) => s.map((p) => ({ ...p })));
    this.garland = (t.garland ?? []).map((s) => s.map((p) => ({ ...p })));
    this.repaintStrands();
    for (const o of t.ornaments ?? []) {
      const slot = this.slots.find((s) => s.item.id === o.itemId);
      if (!slot) continue;
      const p = fromNorm(this.box, o.x, o.y);
      let best = -1, bd = 60;
      this.anchors.forEach((a, i) => { const d = Math.hypot(a.x - p.x, a.y - p.y); if (!this.used.has(i) && d < bd) { bd = d; best = i; } });
      if (best < 0) continue;
      const orn = this.makeOrn(slot);
      this.hang(orn, best, false);
    }
    this.lightsOn = !!t.lightsOn;
    this.placePlug(false);
    this.applyLights(false);
  }

  private setStep(s: Step): void {
    this.step = s;
    (window as unknown as { __treeStep: Step }).__treeStep = s;
  }

  private say(text: string): void {
    if (text === this.lastHint) return;
    this.lastHint = text;
    this.setHint(text);
  }

  private refresh(animate: boolean): void {
    if (this.step === 'done') return;
    const d = this.deco();
    const n = d.ornaments.length;
    const s: Step = n < GOAL_ORNAMENTS ? 'ornaments' : !d.tinsel.length ? 'tinsel' : !d.garland.length ? 'garland' : !d.topper ? 'topper' : !d.lightsOn ? 'lights' : 'ready';
    this.setStep(s);
    const met = goalMet(d);
    const firstTime = store.chore('tree').timesDone === 0;
    let hint: string;
    if (this.tool) {
      const list = this.tool === 'tinsel' ? this.tinsel : this.garland;
      hint = list.length >= MAX_STRANDS ? this.tt('toolFull') : this.tt(this.tool === 'tinsel' ? 'toolTinsel' : 'toolBeads', { n: list.length });
    } else if (met && !this.dirty && !firstTime) hint = this.tt('again');
    else hint = s === 'ornaments' ? this.tt('ornaments', { n }) : this.tt(s);
    this.say(hint);
    const showDone = met && (this.dirty || firstTime);
    if (showDone && !this.donePill.visible) { this.donePill.setVisible(true); if (animate) { this.juice.pop(this.donePill, 0.2); this.sfx('ding', { volume: 0.6 }); } }
    else if (!showDone) this.donePill.setVisible(false);
    const any = n > 0 || d.tinsel.length > 0 || d.garland.length > 0 || !!d.topper || d.lightsOn;
    this.redoPill.setVisible(any);
    this.syncDebug();
  }

  private tick(dt: number): void {
    for (const o of this.orns) if (o.hung && o.thread.visible) o.thread.setAngle(o.img.angle);
    if (this.lightsOn) {
      this.lightT += dt / 1000;
      const t = this.lightT;
      this.bulbs.forEach((b, i) => {
        // slow chase + gentle twinkle
        const chase = 0.5 + 0.5 * Math.sin(t * 1.6 - i * 0.55);
        const tw = 0.85 + 0.15 * Math.sin(t * 5.3 + i * 2.1);
        b.glow.setAlpha((0.35 + 0.55 * chase) * tw);
        b.glow.setScale(0.36 + 0.12 * chase);
        b.halo.setAlpha((0.25 + 0.35 * chase) * tw);
      });
    }
  }

  private syncDebug(): void {
    if (typeof window === 'undefined' || !this.slots) return;
    const self = this;
    (window as unknown as { __tree: () => unknown }).__tree = () => ({
      step: self.step,
      tool: self.tool,
      lift: LIFT,
      hung: self.orns.filter((o) => o.hung).length,
      page: self.page,
      pages: self.pages,
      pageNext: self.pageBtns[1] ? { x: self.pageBtns[1].x, y: self.pageBtns[1].y } : null,
      slots: self.slots.map((s) => ({
        id: s.item.id, count: s.count, page: s.page,
        x: s.x, y: s.y, px: s.top?.img.x ?? null, py: s.top?.img.y ?? null, ready: !!s.top && s.page === self.page,
      })),
      anchors: self.anchors.map((a, i) => ({ x: a.x, y: a.y, tier: a.tier, free: !self.used.has(i) })),
      tools: Object.fromEntries((['tinsel', 'garland'] as Tool[]).map((k) => [k, { x: self.toolImgs[k]?.x, y: self.toolImgs[k]?.y }])),
      toppers: self.toppers.map((t) => ({ id: t.item.id, x: t.img.x, y: t.img.y, onTip: t.onTip })),
      tip: self.tip,
      tree: { ...self.box },
      plug: { x: self.L.socket.x - 6, y: self.L.socket.y + 60 },
      lightsOn: self.lightsOn,
      tinsel: self.tinsel.length,
      garland: self.garland.length,
      done: { visible: self.donePill?.visible, x: self.donePill?.x, y: self.donePill?.y },
      redo: { visible: self.redoPill?.visible, x: self.redoPill?.x, y: self.redoPill?.y },
      undo: { visible: self.undoPill?.visible, x: self.undoPill?.x, y: self.undoPill?.y },
      quality: quality(self.deco()),
    });
  }
}
