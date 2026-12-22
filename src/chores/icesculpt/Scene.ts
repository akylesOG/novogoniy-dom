import Phaser from 'phaser';
import { ChoreScene } from '../../core/ChoreScene';
import { phase } from '../../core/clock';
import { addLampGlow, addSnowStreaks, applyCinematicLook, ensureLookTextures, LOOK_TEX } from '../../core/look';
import { store } from '../../core/save';
import { FOCAL, FONT_UI, H, W, hex } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import {
  bakeCommon, bakeDesign, bakeFreeThumb, bakePreview, BW, BH, chipKey, DESIGNS, details, encodeBits, G, GX, GY, hazeKey, inKey, inside, KEYS,
  makeSheen, outline, previewKey, roughKey, sceneKey, UNLOCK, type Design, type Pt,
} from './art';

type Img = Phaser.GameObjects.Image;
type RT = Phaser.GameObjects.RenderTexture;
type Gfx = Phaser.GameObjects.Graphics;
type Emitter = Phaser.GameObjects.Particles.ParticleEmitter;
type St = 'pick' | 'pour' | 'freeze' | 'saw' | 'chisel' | 'rasp' | 'engrave' | 'polish' | 'light' | 'photo' | 'end';
type Stage = 'pour' | 'saw' | 'chisel' | 'rasp' | 'engrave' | 'polish';
type Tool = 'bucket' | 'saw' | 'chisel' | 'rasp' | 'engraver' | 'cloth' | 'torch';
interface GalleryEntry { design: Design; acc: number; hue: number; score?: number }
interface FreeEntry { shape: string; hue: number; score?: number }
/** saved state; `made` + `gallery` are read by the hub badge — keep their shape */
interface Book { made: Partial<Record<Design, number>>; gallery: GalleryEntry[]; free?: FreeEntry[] }
/** everything erased from the block, replayed onto the overlay layers; keep = survives the rasp's clean re-cut (dents, short block) */
type Erase = { k: 'poly'; pts: Pt[]; keep: boolean } | { k: 'chip'; x: number; y: number; r: number; rot: number; i: number; keep: boolean };

const D = { shadow: 1, block: 3, engrave: 3.5, edge: 3.6, mould: 3.8, chunk: 4, guide: 6, lantern: 8, fx: 12, tool: 14, tray: 1700, judge: 1800, card: 2600 } as const;
const PALETTE = [0xff5a4a, 0xffb23a, 0x7ee06a, 0x4ab8ff, 0xb87bff, 0xff7ac8];
const WEIGHT: Record<Stage, number> = { pour: 0.1, saw: 0.15, chisel: 0.3, rasp: 0.15, engrave: 0.2, polish: 0.1 };
const TOOL_OF: Record<Stage, Tool> = { pour: 'bucket', saw: 'saw', chisel: 'chisel', rasp: 'rasp', engrave: 'engraver', polish: 'cloth' };
const TOOL_KEY: Record<Tool, string> = { bucket: KEYS.bucket, saw: KEYS.saw, chisel: KEYS.chisel, rasp: KEYS.rasp, engraver: KEYS.engraver, cloth: KEYS.cloth, torch: KEYS.torch };
const REAL = { pour: 0.3, freeze: 1500, cuts: 6, sawK: 2, chR: 32, chNeed: 0.9, rasp: 0.24, raspNeed: 0.85, engTol: 26, engNeed: 0.86, polR: 46, pol: 0.26, polNeed: 0.85, showMs: 1800 };
const FAST: typeof REAL = { pour: 0.5, freeze: 450, cuts: 2, sawK: 0.5, chR: 64, chNeed: 0.55, rasp: 0.8, raspNeed: 0.5, engTol: 70, engNeed: 0.5, polR: 90, pol: 0.7, polNeed: 0.5, showMs: 600 };
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const tierOf = (r: number) => (r >= 0.85 ? 3 : r >= 0.6 ? 2 : 1);
const starStr = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n);
const lerpC = (a: number, b: number, t: number) => {
  const r = (a >> 16 & 255) + ((b >> 16 & 255) - (a >> 16 & 255)) * t, g = (a >> 8 & 255) + ((b >> 8 & 255) - (a >> 8 & 255)) * t, bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(bl);
};

// ── convex-polygon helpers (block-local px) ──────────────────────────────────────────────────────
/** keep the part of a convex polygon where p·n ≤ c (below) or ≥ c */
function clipHalf(poly: Pt[], nx: number, ny: number, c: number, below: boolean): Pt[] {
  const out: Pt[] = [], f = (p: Pt) => (p.x * nx + p.y * ny - c) * (below ? 1 : -1);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = f(a), fb = f(b);
    if (fa <= 0) out.push(a);
    if ((fa < 0 && fb > 0) || (fa > 0 && fb < 0)) { const t = fa / (fa - fb); out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
  }
  return out;
}
const areaOf = (p: Pt[]) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
const centroid = (p: Pt[]): Pt => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length });
function lineInPoly(poly: Pt[], nx: number, ny: number, c: number): [Pt, Pt] | null {
  const hits: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length], fa = a.x * nx + a.y * ny - c, fb = b.x * nx + b.y * ny - c;
    if ((fa <= 0 && fb > 0) || (fa > 0 && fb <= 0)) { const t = fa / (fa - fb); hits.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); }
  }
  return hits.length >= 2 ? [hits[0], hits[1]] : null;
}
function segDist(px: number, py: number, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1, t = clamp(((px - a.x) * dx + (py - a.y) * dy) / l2);
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
}

/**
 * ICE SCULPTURE on the pond (room 'pond'). A judge, grandpa Mikhalych, comments and rates every stage:
 *   pick a design (or free carving) → POUR water into the mould, stop at the line → it freezes
 *   → SAW: back-and-forth swipes along straight guide cuts; each chunk cracks and slides off with weight
 *   → CHISEL + mallet: tap by the outline to set the chisel, tap it on the beat ring for bigger chips (too deep = a visible dent)
 *   → RASP: back-and-forth rubbing wipes the rough frost off the edges, then the shape snaps clean
 *   → ENGRAVER (unlocks after 1 run): trace dotted details · POLISH with the cloth (circles) or the blow-torch (unlocks after 3; don't linger)
 *   → pick lantern colours and light it → PHOTO: flash, a framed card flies into the gallery.
 * The block is a RenderTexture: removed ice is really erased. quality = weighted stage ratings. Saved state = Book.
 */
export default class IceSculptScene extends ChoreScene {
  private st: St = 'pick';
  private fast = false;
  private all = false;
  private free = false;
  private design: Design = 'swan';
  private book: Book = { made: {}, gallery: [] };
  private done = 0;
  private cx = W / 2;
  private cy = 0;
  private bx = 0;
  private by = 0;
  private trayY = 0;
  private P = REAL;
  private flow: Stage[] = [];
  private ratings: Partial<Record<Stage, number>> = {};
  private cards: { id: string; x: number; y: number; locked: boolean; parts: Phaser.GameObjects.GameObject[] }[] = [];
  private pickerParts: Phaser.GameObjects.GameObject[] = [];
  // carving model
  private pts: Pt[] = [];
  private ice = new Uint8Array(0);
  private sd = new Float32Array(0);
  private log: Erase[] = [];
  private blockPoly: Pt[] = [];
  private level = 0;
  private sc!: Phaser.GameObjects.Container;
  private carveRT!: RT;
  private roughRT!: RT;
  private hazeRT!: RT;
  private chunkRTs: RT[] = [];
  private chunkI = 0;
  private dirty = new Set<RT>();
  private eg!: Gfx;
  private shine!: Img;
  private litImg!: Img;
  private sheenImg?: Img;
  private sheenDraw: (t: number) => void = () => {};
  private guideG!: Gfx;
  private edgeG!: Gfx;
  private fxG!: Gfx;
  private flashG!: Gfx;
  private engraveG!: Gfx;
  private dust!: Emitter;
  private shards!: Emitter;
  private twinkle!: Emitter;
  private splash!: Emitter;
  private steam!: Emitter;
  private pctPill!: Pill;
  private doneBtn?: Pill;
  private lightBtn?: Pill;
  private tool!: Img;
  private mallet!: Img;
  private down = false;
  private lx = 0;
  private ly = 0;
  private sndT = 0;
  // pour
  private waterImg?: Img;
  private mould?: Img;
  private bucket?: Img;
  private pouring = false;
  // saw
  private plan: { nx: number; ny: number; c: number }[] = [];
  private cut = 0;
  private seg: [Pt, Pt] | null = null;
  private sawProg = 0;
  private sawNeed = 1;
  private sawing = false;
  private para = 0;
  private tot = 0;
  private paraAll = 0;
  private totAll = 0;
  private lastSign = 0;
  private strokeLen = 0;
  private sawBusy = false;
  // chisel
  private tip: Pt | null = null;
  private tipN: Pt = { x: 0, y: -1 };
  private beat0 = 0;
  private period = 620;
  private combo = 0;
  private strikes = 0;
  private perfects = 0;
  private dmg = 0;
  private target0 = 0;
  private removedT = 0;
  private chR = 32;
  private lastBeat = -1;
  private ouchT = -1e9;
  // rasp / polish grids
  private cells: number[] = [];
  private val = new Float32Array(0);
  private prog = 0;
  private useful = 0;
  private stamps = 0;
  private lastDx = 0;
  private lastDy = 0;
  private circleD = 0;
  private moveD = 0;
  private lastAng = 0;
  private polTool: 'cloth' | 'torch' = 'cloth';
  private anchor: Pt = { x: 0, y: 0 };
  private anchorT = 0;
  private drips = 0;
  private flame?: Img;
  // engrave
  private strokes: Pt[][] = [];
  private sIdx = 0;
  private covered = new Uint8Array(0);
  private coveredN = 0;
  private on = 0;
  private off = 0;
  private lastCut: Pt | null = null;
  private tx = 0;
  private ty = 0;
  private chx = 0;
  private chy = 0;
  private dotsDirty = false;
  // light / photo
  private lanterns: { x: number; y: number; body: Img; glow: Img; ci: number; on: number }[] = [];
  private litT = 0;
  private litOn = false;
  private baseGlow?: Img;
  private hue = 0;
  private quality = 0;
  // judge + tray
  private judge!: Phaser.GameObjects.Container;
  private judgeImg!: Img;
  private bubble!: Phaser.GameObjects.Container;
  private bubbleG!: Gfx;
  private bubbleT!: Phaser.GameObjects.Text;
  private bubbleEv?: Phaser.Time.TimerEvent;
  private tray!: Phaser.GameObjects.Container;
  private slots: { tool: Tool; x: number; img: Img; mark: Phaser.GameObjects.Text }[] = [];
  private trayRing!: Gfx;
  private slotR = 44;

  constructor() { super('icesculpt'); }

  protected build(): void {
    Object.assign(this, {
      st: 'pick', free: false, flow: [], ratings: {}, cards: [], pickerParts: [], log: [], chunkRTs: [], chunkI: 0, dirty: new Set(), down: false, pouring: false,
      level: 0, plan: [], cut: 0, seg: null, sawing: false, sawBusy: false, paraAll: 0, totAll: 0, tip: null, combo: 0, strikes: 0, perfects: 0, dmg: 0, removedT: 0,
      lastBeat: -1, ouchT: -1e9, prog: 0, useful: 0, stamps: 0, circleD: 0, moveD: 0, polTool: 'cloth', drips: 0, strokes: [], sIdx: 0, on: 0, off: 0, lastCut: null,
      lanterns: [], litOn: false, litT: 0, quality: 0, slots: [], doneBtn: undefined, lightBtn: undefined, waterImg: undefined, mould: undefined, bucket: undefined,
      sheenImg: undefined, flame: undefined, baseGlow: undefined, bubbleEv: undefined,
    });
    const q = new URLSearchParams(location.search);
    this.fast = q.get('sculptFast') === '1';
    this.all = q.get('sculptAll') === '1';
    this.P = this.fast ? FAST : REAL;
    const saved = store.chore('icesculpt').state as Partial<Book> | undefined;
    this.book = { made: { ...(saved?.made ?? {}) }, gallery: [...(saved?.gallery ?? [])], free: [...(saved?.free ?? [])] };
    this.done = this.all ? 99 : store.chore('icesculpt').timesDone;
    this.trayY = this.rows.bottom - 22;
    this.cy = Math.round(Math.max(this.rows.top + 215 + BH / 2, Math.min(H * 0.5, this.trayY - 330 - BH / 2)));
    this.bx = this.cx - BW / 2; this.by = this.cy - BH / 2;

    const ph = phase();
    bakeCommon(this, H, ph);
    ensureLookTextures(this);
    this.add.image(0, 0, sceneKey(H, ph)).setOrigin(0).setDepth(0);
    addLampGlow(this, 90, this.cy - BH / 2 - 10, 0xffa646, 300, { depth: 1, alpha: ph === 'day' ? 0.15 : 0.4 });
    this.eg = this.make.graphics({}, false);
    const mkP = (key: string, cfg: Phaser.Types.GameObjects.Particles.ParticleEmitterConfig, depth: number = D.fx) => this.add.particles(0, 0, key, { emitting: false, ...cfg }).setDepth(depth);
    this.dust = mkP(KEYS.flake, { speed: { min: 30, max: 170 }, angle: { min: 180, max: 360 }, gravityY: 320, lifespan: { min: 500, max: 900 }, scale: { start: 0.45, end: 0 }, alpha: { start: 0.95, end: 0 }, tint: [0xffffff, 0xe6f6ff] });
    this.shards = mkP(KEYS.shard, { speed: { min: 140, max: 380 }, angle: { min: 200, max: 340 }, gravityY: 1000, lifespan: 900, rotate: { start: 0, end: 540 }, scale: { min: 0.6, max: 1.3 }, alpha: { start: 1, end: 0.2 } });
    this.twinkle = mkP(KEYS.flake, { speed: { min: 10, max: 60 }, lifespan: 700, scale: { start: 0.7, end: 0 }, alpha: { start: 1, end: 0 }, blendMode: 'ADD' });
    this.splash = mkP(KEYS.flake, { speed: { min: 60, max: 200 }, angle: { min: 200, max: 340 }, gravityY: 700, lifespan: 600, scale: { start: 0.5, end: 0.1 }, tint: [0x8fd0ff, 0xd8f2ff] });
    this.steam = mkP(KEYS.flake, { speedY: { min: -110, max: -50 }, speedX: { min: -30, max: 30 }, lifespan: 900, scale: { start: 0.5, end: 1.6 }, alpha: { start: 0.45, end: 0 } });
    this.tool = this.add.image(0, 0, KEYS.saw).setDepth(D.tool).setVisible(false);
    this.mallet = this.add.image(0, 0, KEYS.mallet).setOrigin(0.5, 0.96).setDepth(D.tool + 1).setVisible(false);
    this.pctPill = pill(this, this.rows.right - 70, this.rows.top + 38, '', undefined, { icon: '🧊', width: 140 });
    this.pctPill.setVisible(false);
    addSnowStreaks(this);
    applyCinematicLook(this, { phase: ph });

    this.input.on('pointerdown', (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => { if (!(over && over.length)) this.onDown(p.x, p.y); });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => { if (p.isDown) this.onMove(p.x, p.y); });
    this.input.on('pointerup', () => this.onUp());

    const pre = q.get('sculptDesign') as Design | null;
    if (q.get('sculptMode') === 'free') this.startDesign('free');
    else if (pre && DESIGNS.some((d) => d.id === pre)) this.startDesign(pre);
    else this.buildPicker();
  }

  // ── picker + gallery ─────────────────────────────────────────────────────────────────────────
  private buildPicker(): void {
    this.setHint(this.tt('pick'));
    const cw = 290, ch = 184, y0 = this.rows.top + 300;
    const items: { id: string; unlock: number }[] = [...DESIGNS, { id: 'free', unlock: UNLOCK.free }];
    items.forEach((d, i) => {
      const x = W / 2 + (i % 2 ? 1 : -1) * 160, y = y0 + Math.floor(i / 2) * (ch + 14), locked = this.done < d.unlock;
      const g = this.add.graphics().setDepth(2010);
      g.fillStyle(d.id === 'free' ? 0x2a1a4a : 0x0a1a3a, 0.5); g.fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 36);
      g.lineStyle(3, locked ? 0x6d86b4 : d.id === 'free' ? 0xffd27a : 0xbfe8ff, locked ? 0.4 : 0.85); g.strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 36);
      let im: Img;
      if (d.id === 'free') im = this.add.image(x, y - 20, KEYS.chisel).setAngle(30).setScale(0.75);
      else { bakePreview(this, d.id as Design); im = this.add.image(x, y - 18, previewKey(d.id as Design)).setScale(0.85); }
      im.setDepth(2011);
      if (locked) im.setTint(0x9fb6e0).setAlpha(0.28);
      const n = d.id === 'free' ? (this.book.free?.length ?? 0) : this.book.made[d.id as Design] ?? 0;
      const label = locked ? `🔒 ${this.tt('locked')}` : this.tt('d.' + d.id);
      const tx = this.add.text(x, y + ch / 2 - 30, label, { fontFamily: FONT_UI, fontSize: locked ? '24px' : '32px', fontStyle: 'bold', color: hex(locked ? 0xa9bbdc : FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 5 }).setOrigin(0.5).setDepth(2012);
      const parts: Phaser.GameObjects.GameObject[] = [g, im, tx];
      if (n > 0 && !locked) parts.push(this.add.text(x + cw / 2 - 22, y - ch / 2 + 18, `×${n}`, { fontFamily: FONT_UI, fontSize: '24px', fontStyle: 'bold', color: hex(FOCAL.gold), stroke: hex(FOCAL.ink), strokeThickness: 4 }).setOrigin(1, 0).setDepth(2012));
      if (!locked) {
        const z = this.add.zone(x, y, cw, ch).setInteractive().setDepth(2013);
        z.on('pointerdown', () => { if (this.st === 'pick') { this.sfx('pop'); this.juice.pop(im, 0.2); this.startDesign(d.id as Design | 'free'); } });
        parts.push(z);
        this.tweens.add({ targets: im, y: im.y - 5, duration: 1400 + i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
      }
      this.cards.push({ id: d.id, x, y, locked, parts });
    });
    const gp = pill(this, W / 2, this.rows.bottom - 22, `${this.tt('gallery')} (${this.book.gallery.length + (this.book.free?.length ?? 0)})`, () => this.openGallery(), { icon: '🖼', width: 340 });
    gp.setDepth(2014);
    this.pickerParts.push(gp);
  }

  private openGallery(): void {
    if (this.st !== 'pick') return;
    this.sfx('paper');
    const parts: Phaser.GameObjects.GameObject[] = [];
    const shade = this.add.rectangle(W / 2, H / 2, W, H, FOCAL.ink, 0.72).setDepth(2400).setInteractive();
    parts.push(shade, this.add.text(W / 2, this.rows.top + 130, `🖼 ${this.tt('gallery')}`, { fontFamily: FONT_UI, fontSize: '46px', fontStyle: 'bold', color: hex(FOCAL.snow), stroke: hex(FOCAL.ink), strokeThickness: 6 }).setOrigin(0.5).setDepth(2401));
    const items: { key: string; acc: number; hue: number; name: string }[] = [
      ...this.book.gallery.map((e) => { bakePreview(this, e.design); return { key: previewKey(e.design), acc: e.acc, hue: e.hue, name: this.tt('d.' + e.design) }; }),
      ...(this.book.free ?? []).map((e, i) => { const k = `icesculpt.free.${i}.${e.shape.length}.${e.shape.slice(40, 60)}`; bakeFreeThumb(this, k, e.shape); return { key: k, acc: (e.score ?? 9) / 10, hue: e.hue, name: this.tt('d.free') }; }),
    ];
    if (!items.length) parts.push(this.add.text(W / 2, H / 2, this.tt('galleryEmpty'), { fontFamily: FONT_UI, fontSize: '30px', color: hex(FOCAL.snow), align: 'center', wordWrap: { width: 520 } }).setOrigin(0.5).setDepth(2401));
    items.slice(0, 12).forEach((it, i) => {
      const x = W / 2 + ((i % 3) - 1) * 210, y = this.rows.top + 300 + Math.floor(i / 3) * 230;
      const g = this.add.graphics().setDepth(2401);
      g.fillStyle(0x6a4428, 1); g.fillRoundedRect(x - 92, y - 104, 184, 208, 14); g.fillStyle(0x16224e, 1); g.fillRect(x - 78, y - 90, 156, 150);
      g.fillStyle(PALETTE[it.hue % PALETTE.length], 0.28); g.fillCircle(x, y - 10, 70);
      parts.push(g, this.add.image(x, y - 16, it.key).setScale(0.9).setDepth(2402));
      parts.push(this.add.text(x, y + 80, `${it.name}\n${starStr(tierOf(it.acc))}`, { fontFamily: FONT_UI, fontSize: '20px', align: 'center', color: hex(FOCAL.snow), lineSpacing: -4 }).setOrigin(0.5).setDepth(2402));
    });
    shade.once('pointerdown', () => { this.sfx('tap'); parts.forEach((o) => o.destroy()); });
  }

  // ── start: model, layers, judge, tray ────────────────────────────────────────────────────────
  private startDesign(d: Design | 'free'): void {
    this.free = d === 'free';
    if (d !== 'free') this.design = d;
    this.cards.forEach((c) => c.parts.forEach((o) => o.destroy())); this.cards = [];
    this.pickerParts.forEach((o) => o.destroy()); this.pickerParts = [];
    this.flow = this.free ? ['pour', 'chisel', 'polish'] : ['pour', 'saw', 'chisel', 'rasp', ...(this.done >= UNLOCK.engraver ? ['engrave' as const] : []), 'polish'];
    bakeDesign(this, this.design);
    // grid: ice inside the rounded block, signed distance to the outline (−inside)
    this.pts = outline(this.design).map((p) => ({ x: p.x + BW / 2, y: p.y + BH / 2 }));
    this.ice = new Uint8Array(GX * GY); this.sd = new Float32Array(GX * GY);
    for (let i = 0; i < GX * GY; i++) {
      const x = ((i % GX) + 0.5) * G, y = (Math.floor(i / GX) + 0.5) * G;
      const qx = Math.max(0, Math.abs(x - BW / 2) - (BW / 2 - 44)), qy = Math.max(0, Math.abs(y - BH / 2) - (BH / 2 - 44));
      this.ice[i] = x < BW && y < BH && Math.hypot(qx, qy) <= 44 ? 1 : 0;
      if (this.free) { this.sd[i] = -999; continue; }
      let best = 1e9; for (const p of this.pts) { const dd = (p.x - x) ** 2 + (p.y - y) ** 2; if (dd < best) best = dd; }
      this.sd[i] = inside(this.pts, x, y) ? -Math.sqrt(best) : Math.sqrt(best);
    }
    const sh = this.add.graphics().setDepth(D.shadow);
    sh.fillStyle(0x16224e, 0.35); sh.fillEllipse(this.cx, this.cy + BH / 2 + 8, BW + 40, 70);
    const mk = () => this.add.renderTexture(-BW / 2, -BH / 2, BW, BH).setOrigin(0);
    this.carveRT = mk().setVisible(false);
    this.roughRT = mk().setVisible(false);
    this.hazeRT = mk().setVisible(false);
    const tex = this.carveRT.texture;
    this.shine = this.add.image(0, 0, tex).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    this.litImg = this.add.image(0, 0, tex).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0);
    const kids: Phaser.GameObjects.GameObject[] = [this.carveRT, this.roughRT, this.hazeRT, this.shine, this.litImg];
    if (!this.free) {
      this.sheenDraw = makeSheen(this, this.design);
      this.sheenImg = this.add.image(-BW / 2, -BH / 2, KEYS.sheen).setOrigin(0).setBlendMode(Phaser.BlendModes.ADD).setVisible(false);
      kids.push(this.sheenImg);
    }
    this.sc = this.add.container(this.cx, this.cy, kids).setDepth(D.block);
    for (let i = 0; i < 2; i++) this.chunkRTs.push(this.add.renderTexture(0, 0, BW, BH).setDepth(D.chunk).setVisible(false));
    this.edgeG = this.add.graphics().setDepth(D.edge);
    this.engraveG = this.add.graphics().setDepth(D.engrave);
    this.guideG = this.add.graphics().setDepth(D.guide);
    this.fxG = this.add.graphics().setDepth(D.guide + 0.1);
    this.flashG = this.add.graphics().setDepth(D.guide + 0.2);
    this.buildJudge();
    this.buildTray();
    this.pctPill.setVisible(true).setLabel('');
    this.say(this.tt(this.free ? 'j.hiFree' : 'j.hi'), 3400);
    this.startPour();
  }

  private buildJudge(): void {
    const jx = this.rows.left + 74, jy = this.trayY - 60;
    const im = this.add.image(0, 0, KEYS.judge).setOrigin(0.5, 1).setScale(0.8);
    this.judgeImg = im;
    this.judge = this.add.container(jx, jy + 200, [im]).setDepth(D.judge);
    this.tweens.add({ targets: this.judge, y: jy, duration: 600, ease: 'Back.easeOut', delay: 200 });
    this.tweens.add({ targets: this.judge, angle: { from: -2, to: 2 }, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    this.bubbleG = this.add.graphics();
    this.bubbleT = this.add.text(20, 0, '', { fontFamily: FONT_UI, fontSize: '26px', color: hex(FOCAL.ink), wordWrap: { width: 390 }, lineSpacing: -2 }).setOrigin(0, 1);
    this.bubble = this.add.container(jx + 52, jy - 150, [this.bubbleG, this.bubbleT]).setDepth(D.judge + 1).setAlpha(0);
  }
  private say(text: string, ms = 2800): void {
    const t = this.bubbleT, g = this.bubbleG;
    t.setText(text);
    const w = Math.min(440, t.width + 40), h = t.height + 26;
    t.setPosition(20, -13);
    g.clear(); g.fillStyle(0x10183a, 0.25); g.fillRoundedRect(4, -h + 5, w, h, 22);
    g.fillStyle(0xfffaf0, 0.97); g.fillRoundedRect(0, -h, w, h, 22); g.fillTriangle(14, -4, 44, -4, -6, 26);
    this.bubble.setScale(0.85).setAlpha(0);
    this.tweens.killTweensOf(this.bubble);
    this.tweens.add({ targets: this.bubble, scale: 1, alpha: 1, duration: 260, ease: 'Back.easeOut' });
    this.juice.pop(this.judgeImg, 0.06);
    this.bubbleEv?.remove();
    this.bubbleEv = this.time.delayedCall(ms, () => this.tweens.add({ targets: this.bubble, alpha: 0, duration: 300 }));
  }

  private buildTray(): void {
    const tools: Tool[] = this.flow.map((s) => TOOL_OF[s]);
    if (this.done >= UNLOCK.torch) tools.push('torch');
    const n = tools.length, sp = Math.min(118, (W - 260) / Math.max(1, n - 1)), x0 = W / 2 + 70 - (sp * (n - 1)) / 2;
    const rr = Math.min(44, sp / 2 - 3);
    this.slotR = rr;
    const bg = this.add.graphics();
    bg.fillStyle(0x0a1430, 0.5); bg.fillRoundedRect(x0 - 70 - W / 2, -56, sp * (n - 1) + 140, 112, 40);
    this.trayRing = this.add.graphics();
    this.tray = this.add.container(W / 2, this.trayY, [bg, this.trayRing]).setDepth(D.tray);
    tools.forEach((t, i) => {
      const x = x0 + i * sp - W / 2, src = this.textures.get(TOOL_KEY[t]).getSourceImage() as { width: number; height: number };
      const g = this.add.graphics(); g.fillStyle(0x1c2c5c, 0.85); g.fillCircle(x, 0, rr); g.lineStyle(2, 0xbfe8ff, 0.5); g.strokeCircle(x, 0, rr);
      const img = this.add.image(x, 0, TOOL_KEY[t]).setScale((rr * 1.75) / Math.max(src.width, src.height)).setAngle(t === 'cloth' || t === 'bucket' ? 0 : 35).setAlpha(0.55);
      const mark = this.add.text(x, 40, '', { fontFamily: FONT_UI, fontSize: '18px', fontStyle: 'bold', color: hex(FOCAL.gold), stroke: hex(FOCAL.ink), strokeThickness: 4 }).setOrigin(0.5);
      this.tray.add([g, img, mark]);
      if (t === 'cloth' || t === 'torch') img.setInteractive().on('pointerdown', () => this.pickPolishTool(t));
      this.slots.push({ tool: t, x, img, mark });
    });
  }
  private activeTool(t: Tool): void {
    const s = this.slots.find((q) => q.tool === t);
    if (s) this.juice.pop(s.img, 0.25);
    this.slots.forEach((s) => { const on = s.tool === t; this.tweens.add({ targets: s.img, y: on ? -10 : 0, alpha: on ? 1 : s.mark.text ? 0.8 : 0.55, duration: 220 }); });
    this.trayRing.clear();
    if (s) { this.trayRing.lineStyle(5, FOCAL.gold, 0.95); this.trayRing.strokeCircle(s.x, 0, this.slotR + 4); }
  }
  private pickPolishTool(t: 'cloth' | 'torch'): void {
    if (this.st !== 'polish' || this.polTool === t) return;
    this.polTool = t; this.sfx('tap', { pitch: 1.2 }); this.activeTool(t);
    this.setHint(this.tt(t === 'torch' ? 'polishTorch' : 'polish'));
  }

  // ── stage plumbing ───────────────────────────────────────────────────────────────────────────
  private finishStage(s: Stage, rating: number): void {
    this.ratings[s] = clamp(rating, 0.2, 1);
    const tier = tierOf(this.ratings[s]!);
    this.say(`${starStr(tier)}  ${this.tt(`j.${s}.${tier}`)}`);
    const slot = this.slots.find((q) => q.tool === (s === 'polish' ? this.polTool : TOOL_OF[s]));
    slot?.mark.setText(starStr(tier).replace(/☆/g, ''));
    this.sfx('chime', { pitch: 0.9 + tier * 0.1, volume: 0.6 });
    const next = this.flow[this.flow.indexOf(s) + 1];
    this.time.delayedCall(this.fast ? 300 : 900, () => {
      this.down = false; this.sawing = false; this.tool.setVisible(false); // a finger still down from the last stage must not leak into the next tool
      if (next === 'saw') this.startSaw();
      else if (next === 'chisel') this.startChisel();
      else if (next === 'rasp') this.startRasp();
      else if (next === 'engrave') this.startEngrave();
      else if (next === 'polish') this.startPolish();
      else this.startLight();
    });
  }
  private toLocal(x: number, y: number): Pt { return { x: x - this.bx, y: y - this.by }; }
  private cellAt(lx: number, ly: number): number { const cx = Math.floor(lx / G), cy = Math.floor(ly / G); return cx < 0 || cy < 0 || cx >= GX || cy >= GY ? -1 : cy * GX + cx; }
  private cellPt(i: number): Pt { return { x: ((i % GX) + 0.5) * G, y: (Math.floor(i / GX) + 0.5) * G }; }
  private erasePolys(rt: RT, polys: Pt[][]): void {
    const g = this.eg; g.clear(); g.fillStyle(0xffffff, 1);
    for (const p of polys) g.fillPoints(p as Phaser.Math.Vector2[], true);
    rt.erase(g, 0, 0); rt.render(); // the shared Graphics is read at render time: flush now
  }
  private stampChip(rt: RT, e: Extract<Erase, { k: 'chip' }>): void {
    rt.stamp(chipKey(e.i), undefined, e.x, e.y, { rotation: e.rot, scale: e.r / 27, blendMode: Phaser.BlendModes.ERASE }); this.dirty.add(rt);
  }
  private apply(e: Erase): void { this.log.push(e); if (e.k === 'poly') this.erasePolys(this.carveRT, [e.pts]); else this.stampChip(this.carveRT, e); }
  private replay(rt: RT, keepOnly: boolean): void {
    for (const e of this.log) { if (keepOnly && !e.keep) continue; if (e.k === 'poly') this.erasePolys(rt, [e.pts]); else this.stampChip(rt, e); }
  }
  private fresh(rt: RT, key: string): void { rt.clear(); rt.stamp(key, undefined, 0, 0, { originX: 0, originY: 0 }); this.dirty.add(rt); }
  private outNormal(lx: number, ly: number): { n: Pt; d: number; p: Pt } {
    let bi = 0, best = 1e9;
    for (let i = 0; i < this.pts.length; i++) { const dd = (this.pts[i].x - lx) ** 2 + (this.pts[i].y - ly) ** 2; if (dd < best) { best = dd; bi = i; } }
    const a = this.pts[(bi + this.pts.length - 2) % this.pts.length], b = this.pts[(bi + 2) % this.pts.length], p = this.pts[bi];
    let nx = b.y - a.y, ny = -(b.x - a.x); const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l;
    if (inside(this.pts, p.x + nx * 5, p.y + ny * 5)) { nx = -nx; ny = -ny; }
    const sgn = inside(this.pts, lx, ly) ? -1 : 1;
    return { n: { x: nx, y: ny }, d: Math.sqrt(best) * sgn, p };
  }
  private drawGuide(alpha: number): void {
    const g = this.guideG; g.clear();
    if (this.free) return;
    for (let i = 0; i < this.pts.length; i += 3) {
      const x = this.bx + this.pts[i].x, y = this.by + this.pts[i].y;
      g.fillStyle(0x0b2a5a, 0.3 * alpha); g.fillCircle(x + 1, y + 2, 4.5);
      g.fillStyle(0xffffff, 0.9 * alpha); g.fillCircle(x, y, 3.2);
    }
  }

  // ── 1. pour water into the mould, freeze ─────────────────────────────────────────────────────
  private startPour(): void {
    this.st = 'pour'; this.level = 0;
    this.activeTool('bucket');
    this.mould = this.add.image(this.bx - 32, this.by - 6, KEYS.mould).setOrigin(0).setDepth(D.mould).setAlpha(0);
    this.tweens.add({ targets: this.mould, alpha: 1, duration: 400 });
    this.waterImg = this.add.image(this.bx, this.by, KEYS.block).setOrigin(0).setDepth(D.block).setTint(0x6ab8ff).setAlpha(0.78).setCrop(0, BH, BW, 0);
    this.bucket = this.add.image(this.bx + BW + 6, this.by + 20, KEYS.bucket).setDepth(D.tool).setAngle(-8);
    // fill line
    const g = this.guideG, ly = this.by + BH * 0.08;
    g.clear(); g.fillStyle(0x7ee06a, 0.16); g.fillRect(this.bx, this.by + BH * 0.02, BW, BH * 0.12);
    for (let x = this.bx + 6; x < this.bx + BW; x += 26) { g.fillStyle(0xffffff, 0.9); g.fillRect(x, ly - 2, 14, 4); }
    this.setHint(this.tt('pour'));
  }
  private pourTick(dt: number): void {
    const g = this.fxG; g.clear();
    if (!this.pouring) return;
    this.level = Math.min(1.06, this.level + this.P.pour * dt);
    const lv = Math.min(1, this.level), h = BH * lv, sy = this.by + BH - h;
    this.waterImg?.setCrop(0, BH - h, BW, h);
    const sx = this.bx + BW - 70, t = this.time.now / 90;
    g.lineStyle(16, 0x6ab8ff, 0.7); g.beginPath(); g.moveTo(sx + 14, this.by - 6);
    for (let k = 1; k <= 6; k++) { const yy = this.by - 6 + ((sy - this.by + 6) * k) / 6; g.lineTo(sx + Math.sin(t + k) * 3 - k * 2, yy); }
    g.strokePath(); g.lineStyle(4, 0xe8f8ff, 0.85); g.lineBetween(sx + 10, this.by, sx - 8, sy);
    g.lineStyle(4, 0xe8f8ff, 0.8); g.beginPath();
    for (let x = 0; x <= BW; x += 30) { const yy = sy + Math.sin(t * 0.8 + x / 40) * 3; x ? g.lineTo(this.bx + x, yy) : g.moveTo(this.bx, yy); }
    g.strokePath();
    if (Math.random() < 0.5) this.splash.emitParticleAt(sx - 10, sy, 2);
    if (this.level > 1) this.splash.emitParticleAt(this.bx + (Math.random() < 0.5 ? 4 : BW - 4), this.by + 4, 3);
    if (this.time.now - this.sndT > 260) { this.sndT = this.time.now; this.sfx('pour', { pitch: 0.7 + lv * 0.7, volume: 0.4 }); }
  }
  private stopPour(): void {
    this.pouring = false; this.fxG.clear();
    this.tweens.add({ targets: this.bucket, angle: -8, duration: 250 });
    if (this.level < 0.5) return;
    this.st = 'freeze';
    const err = Math.abs(this.level - 0.92), rating = err < 0.035 ? 1 : 1 - (err - 0.035) * 5;
    this.setHint(this.tt('freeze'));
    this.tweens.add({ targets: this.bucket, x: this.bucket!.x + 200, alpha: 0, duration: 400, onComplete: () => this.bucket?.destroy() });
    const lv = Math.min(1, this.level), top = BH * (1 - lv);
    // the block is as tall as the water was poured
    this.fresh(this.carveRT, KEYS.block);
    this.blockPoly = [{ x: 0, y: top }, { x: BW, y: top }, { x: BW, y: BH }, { x: 0, y: BH }];
    if (top > 2) {
      this.apply({ k: 'poly', pts: [{ x: -10, y: -10 }, { x: BW + 10, y: -10 }, { x: BW + 10, y: top }, { x: -10, y: top }], keep: true });
      for (let i = 0; i < GX * GY; i++) if (this.cellPt(i).y < top) this.ice[i] = 0;
    }
    const o = { t: 0 }, dur = this.P.freeze;
    this.tweens.add({ targets: o, t: 1, duration: dur, onUpdate: () => this.waterImg?.setTint(lerpC(0x6ab8ff, 0xffffff, o.t)) });
    for (let i = 0; i < 8; i++) this.time.delayedCall((i * dur) / 8, () => {
      this.twinkle.explode(6, this.bx + Math.random() * BW, this.by + top + Math.random() * (BH - top));
      this.sfx(i % 2 ? 'crackle' : 'fizz', { pitch: 1.2 + i * 0.05, volume: 0.3 });
    });
    this.time.delayedCall(dur, () => {
      this.carveRT.setVisible(true);
      this.tweens.add({ targets: this.waterImg, alpha: 0, duration: 300, onComplete: () => this.waterImg?.destroy() });
      this.guideG.clear();
      this.tweens.add({ targets: this.mould, y: this.mould!.y + 60, alpha: 0, duration: 450, ease: 'Quad.easeIn', onComplete: () => this.mould?.destroy() });
      this.sfx('thud', { pitch: 1.1 }); this.sfx('magic', { volume: 0.4 });
      this.juice.puff(this.cx, this.cy + BH / 2, 0xffffff, 12);
      this.finishStage('pour', rating);
    });
  }

  // ── 2. saw: straight cuts tangent to the design, back-and-forth ──────────────────────────────
  private startSaw(): void {
    this.st = 'saw'; this.activeTool('saw');
    // greedy plan: the tangent cut (16 directions) that removes the most ice, repeated
    let poly = this.blockPoly; this.plan = [];
    for (let k = 0; k < this.P.cuts; k++) {
      let best = { a: 0, nx: 0, ny: 0, c: 0 };
      for (let j = 0; j < 16; j++) {
        const an = (j * Math.PI) / 8, nx = Math.cos(an), ny = Math.sin(an);
        let h = -1e9; for (const p of this.pts) h = Math.max(h, p.x * nx + p.y * ny);
        const c = h + 20, a = areaOf(clipHalf(poly, nx, ny, c, false));
        if (a > best.a) best = { a, nx, ny, c };
      }
      if (best.a < BW * BH * 0.03) break;
      this.plan.push(best); poly = clipHalf(poly, best.nx, best.ny, best.c, true);
    }
    this.cut = 0; this.drawGuide(0.55);
    this.setHint(this.tt('saw'));
    this.tool.setTexture(KEYS.saw).setOrigin(90 / 230, 46 / 64).setVisible(false);
    this.nextCut();
  }
  private nextCut(): void {
    this.seg = null;
    while (this.cut < this.plan.length && !this.seg) { const c = this.plan[this.cut]; this.seg = lineInPoly(this.blockPoly, c.nx, c.ny, c.c); if (!this.seg) this.cut++; }
    if (!this.seg) { this.endSaw(); return; }
    const [a, b] = this.seg;
    this.sawProg = 0; this.sawNeed = Math.hypot(b.x - a.x, b.y - a.y) * this.P.sawK; this.para = 0; this.tot = 0; this.sawBusy = false;
    this.pctPill.setLabel(`${this.cut + 1}/${this.plan.length}`);
    this.drawKerf();
  }
  private drawKerf(): void {
    const g = this.fxG; g.clear();
    if (!this.seg) return;
    const [a, b] = this.seg, ax = this.bx + a.x, ay = this.by + a.y, bxx = this.bx + b.x, byy = this.by + b.y, f = clamp(this.sawProg / this.sawNeed);
    const n = Math.ceil(Math.hypot(bxx - ax, byy - ay) / 22);
    for (let i = 0; i < n; i += 2) { const u0 = i / n, u1 = Math.min(1, (i + 1) / n); g.lineStyle(5, 0xff9a3a, 0.95); g.lineBetween(ax + (bxx - ax) * u0, ay + (byy - ay) * u0, ax + (bxx - ax) * u1, ay + (byy - ay) * u1); }
    if (f > 0) {
      const ex = ax + (bxx - ax) * f, ey = ay + (byy - ay) * f;
      g.lineStyle(9, 0x0b3a78, 0.6); g.lineBetween(ax + 1, ay + 2, ex + 1, ey + 2);
      g.lineStyle(3, 0xf2fcff, 0.95); g.lineBetween(ax, ay, ex, ey);
    }
  }
  private sawMove(x: number, y: number): void {
    if (!this.seg || this.sawBusy) return;
    const [a, b] = this.seg, ux0 = b.x - a.x, uy0 = b.y - a.y, l = Math.hypot(ux0, uy0) || 1, ux = ux0 / l, uy = uy0 / l;
    const dx = x - this.lx, dy = y - this.ly, along = dx * ux + dy * uy, len = Math.hypot(dx, dy);
    this.lx = x; this.ly = y;
    const p = this.toLocal(x, y), perp = Math.abs((p.x - a.x) * -uy + (p.y - a.y) * ux);
    // saw rides on the line under the finger
    const t = clamp(((p.x - a.x) * ux + (p.y - a.y) * uy) / l, -0.15, 1.15);
    this.tool.setVisible(true).setPosition(this.bx + a.x + ux0 * t, this.by + a.y + uy0 * t).setRotation(Math.atan2(uy, ux));
    if (perp > 120 || len < 0.5) return;
    this.sawProg += Math.abs(along); this.para += Math.abs(along); this.tot += len;
    const sign = Math.abs(along) > 2 ? Math.sign(along) : this.lastSign;
    this.strokeLen += Math.abs(along);
    const f = clamp(this.sawProg / this.sawNeed), kx = this.bx + a.x + ux0 * f, ky = this.by + a.y + uy0 * f;
    if ((sign !== this.lastSign && this.strokeLen > 30) || this.strokeLen > 220) {
      this.strokeLen = 0;
      this.sfx('grate', { pitch: (sign > 0 ? 0.85 : 1.05) + Math.random() * 0.1, volume: 0.45 });
      this.dust.explode(6, kx, ky);
      this.juice.wobble(this.tool, 2);
    }
    this.lastSign = sign;
    if (Math.random() < 0.35) this.dust.emitParticleAt(kx, ky, 1);
    this.drawKerf();
    if (this.sawProg >= this.sawNeed) this.cutThrough();
  }
  private cutThrough(): void {
    const c = this.plan[this.cut];
    this.sawBusy = true; this.sawing = false;
    this.paraAll += this.para; this.totAll += this.tot;
    const chunk = clipHalf(this.blockPoly, c.nx, c.ny, c.c, false);
    this.blockPoly = clipHalf(this.blockPoly, c.nx, c.ny, c.c, true);
    for (let i = 0; i < GX * GY; i++) if (this.ice[i]) { const q = this.cellPt(i); if (q.x * c.nx + q.y * c.ny > c.c) this.ice[i] = 0; }
    // chunk sprite: block texture minus everything outside the (convex) chunk
    const rt = this.chunkRTs[this.chunkI++ % 2], ce = centroid(chunk), L = 2000, quads: Pt[][] = [];
    for (let i = 0; i < chunk.length; i++) {
      const a = chunk[i], b = chunk[(i + 1) % chunk.length], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / l, uy = (b.y - a.y) / l;
      let nx = uy, ny = -ux; if ((ce.x - a.x) * nx + (ce.y - a.y) * ny > 0) { nx = -nx; ny = -ny; }
      quads.push([{ x: a.x - ux * L, y: a.y - uy * L }, { x: b.x + ux * L, y: b.y + uy * L }, { x: b.x + ux * L + nx * L, y: b.y + uy * L + ny * L }, { x: a.x - ux * L + nx * L, y: a.y - uy * L + ny * L }]);
    }
    this.fresh(rt, KEYS.block); this.erasePolys(rt, quads);
    this.tweens.killTweensOf(rt);
    rt.setOrigin(ce.x / BW, ce.y / BH).setPosition(this.bx + ce.x, this.by + ce.y).setAngle(0).setAlpha(1).setVisible(true);
    this.apply({ k: 'poly', pts: chunk, keep: false });
    this.drawEdges();
    // crack flash, jolt, then a heavy slide off and a thud on the pond
    const [a, b] = this.seg!;
    this.seg = null; this.fxG.clear(); this.tool.setVisible(false);
    const f = this.flashG; f.clear(); f.lineStyle(7, 0xffffff, 1); f.lineBetween(this.bx + a.x, this.by + a.y, this.bx + b.x, this.by + b.y); f.setAlpha(1);
    this.tweens.add({ targets: f, alpha: 0, duration: 380 });
    this.sfx('crunch', { pitch: 0.7 + Math.random() * 0.2, volume: 0.8 }); this.sfx('clink', { pitch: 1.5, volume: 0.4 });
    this.time.delayedCall(20, () => this.cameras.main.shake(140, 0.004));
    const side = c.nx === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(c.nx), groundY = this.cy + BH / 2 + 40;
    const fall = Math.max(140, groundY - rt.y);
    this.tweens.chain({ targets: rt, tweens: [
      { x: rt.x + c.nx * 8, y: rt.y + c.ny * 8, angle: side * 3, duration: 110, ease: 'Quad.easeOut' },
      { x: rt.x + c.nx * 90 + side * (c.ny < -0.5 ? 210 : 70), y: rt.y + fall, angle: side * (28 + Math.random() * 20), duration: this.fast ? 380 : 620, ease: 'Quad.easeIn',
        onComplete: () => { this.sfx('thud', { pitch: 0.6 + Math.random() * 0.2 }); this.dust.explode(14, rt.x, groundY); this.cameras.main.shake(120, 0.003); } },
      { y: rt.y + fall - 16, angle: side * 36, duration: 110, yoyo: true, ease: 'Sine.easeOut' },
      { alpha: 0, scale: 0.9, duration: 320, onComplete: () => rt.setVisible(false).setScale(1) },
    ] });
    this.shards.explode(10, this.bx + (a.x + b.x) / 2, this.by + (a.y + b.y) / 2);
    this.cut++;
    this.time.delayedCall(this.fast ? 250 : 520, () => this.nextCut());
  }
  private drawEdges(): void {
    const g = this.edgeG; g.clear();
    const p = this.blockPoly;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      if ((a.x <= 1 && b.x <= 1) || (a.x >= BW - 1 && b.x >= BW - 1) || (a.y >= BH - 1 && b.y >= BH - 1)) continue; // the block's own sides already have a rim
      g.lineStyle(4, 0xf2fcff, 0.75); g.lineBetween(this.bx + a.x, this.by + a.y, this.bx + b.x, this.by + b.y);
      g.lineStyle(2, 0x2a6ab0, 0.35); g.lineBetween(this.bx + a.x + 2, this.by + a.y + 4, this.bx + b.x + 2, this.by + b.y + 4);
    }
  }
  private endSaw(): void {
    this.fxG.clear(); this.tool.setVisible(false);
    const r = this.totAll ? this.paraAll / this.totAll : 1;
    this.finishStage('saw', clamp((r - 0.5) / 0.38, 0.3, 1));
  }

  // ── 3. chisel + mallet: place, then strike on the beat ───────────────────────────────────────
  private startChisel(): void {
    this.st = 'chisel'; this.activeTool('chisel');
    this.target0 = 0; this.removedT = 0;
    for (let i = 0; i < GX * GY; i++) if (this.ice[i] && (this.free || this.sd[i] > 8)) this.target0++;
    this.chR = this.free ? this.P.chR * 0.9 : this.P.chR * clamp(Math.sqrt(this.target0 / 450), 1, 1.5);
    this.beat0 = this.time.now; this.tip = null;
    this.drawGuide(1);
    this.tool.setTexture(KEYS.chisel).setOrigin(35 / 70, 168 / 170).setVisible(false);
    this.setHint(this.tt(this.free ? 'chiselFree' : 'chisel'));
    this.pctPill.setLabel(this.free ? '' : '0%');
    if (this.free) {
      this.doneBtn = pill(this, this.rows.right - 80, this.trayY - 130, this.tt('done'), () => this.endChisel(), { icon: '✓', width: 170, fill: FOCAL.pine, alpha: 0.9 });
      this.doneBtn.setDepth(D.tray + 1);
    }
  }
  private chiselDown(x: number, y: number): void {
    if (this.tip) {
      const r = this.tool.rotation - Math.PI / 2, hEnd = { x: this.tip.x + Math.cos(r) * 120, y: this.tip.y + Math.sin(r) * 120 };
      if (Math.hypot(x - this.tip.x, y - this.tip.y) < 46 || segDist(x, y, this.tip, hEnd) < 40) { this.strike(); return; }
    }
    const l = this.toLocal(x, y), ci = this.cellAt(l.x, l.y);
    if (ci < 0) return;
    let p = { x, y }, n = { x: 0, y: -1 };
    if (!this.free) {
      const o = this.outNormal(l.x, l.y);
      n = o.n;
      if (Math.abs(o.d) < 14) p = { x: this.bx + o.p.x, y: this.by + o.p.y }; // magnet onto the line
    } else {
      const dx = l.x - BW / 2, dy = l.y - BH / 2, d = Math.hypot(dx, dy) || 1; n = { x: dx / d, y: dy / d };
    }
    this.tip = p; this.tipN = n;
    // handle leans outward and up
    const vx = n.x, vy = n.y - 0.7, vl = Math.hypot(vx, vy) || 1;
    const rot = Math.atan2(vy / vl, vx / vl) + Math.PI / 2;
    this.tool.setVisible(true).setAlpha(1).setPosition(p.x, p.y).setRotation(rot);
    const hx = p.x + (vx / vl) * 150, hy = p.y + (vy / vl) * 150;
    this.mallet.setVisible(true).setPosition(hx + 60, hy + 50).setRotation(rot - 1.1).setData('rot', rot);
    this.sfx('tap', { pitch: 1.4, volume: 0.5 });
  }
  private strike(): void {
    if (!this.tip) return;
    const now = this.time.now, ph = ((now - this.beat0) % this.period) / this.period, off = Math.min(ph, 1 - ph) * this.period;
    const tier = this.fast ? 2 : off < 95 ? 2 : off < 210 ? 1 : 0;
    this.combo = tier === 2 ? this.combo + 1 : 0;
    this.strikes++; if (tier === 2) this.perfects++;
    const R = this.chR * [0.72, 1, 1.3][tier] * (1 + Math.min(this.combo, 5) * 0.05);
    const tl = this.toLocal(this.tip.x, this.tip.y);
    let cxl = tl.x, cyl = tl.y;
    let nearLine = false;
    if (!this.free) { const o = this.outNormal(tl.x, tl.y); if (Math.abs(o.d) < R) { nearLine = true; cxl += this.tipN.x * R * 0.6; cyl += this.tipN.y * R * 0.6; } }
    const thr = 0.4 * R + 8;
    let got = 0, hurt = 0;
    const r2 = (R * 0.92) ** 2;
    const x0 = Math.max(0, Math.floor((cxl - R) / G)), x1 = Math.min(GX - 1, Math.floor((cxl + R) / G)), y0 = Math.max(0, Math.floor((cyl - R) / G)), y1 = Math.min(GY - 1, Math.floor((cyl + R) / G));
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const i = yy * GX + xx; if (!this.ice[i]) continue;
      const q = this.cellPt(i); if ((q.x - cxl) ** 2 + (q.y - cyl) ** 2 > r2) continue;
      const s = this.sd[i];
      if (this.free || s > 0) { this.ice[i] = 0; got++; if (this.free || s > 8) this.removedT++; }
      else if (s < -thr) { this.ice[i] = 0; hurt++; }
    }
    // a clean chip by the line bites only the outside (the visual follows the protected edge)
    const vs = nearLine && !hurt ? 0.3 : 0;
    if (got + hurt > 0 || this.free) this.apply({ k: 'chip', x: cxl + this.tipN.x * R * vs, y: cyl + this.tipN.y * R * vs, r: R * (1 - vs * 0.3), rot: Math.random() * 6.28, i: Math.floor(Math.random() * 3), keep: hurt > 0 });
    this.dmg += hurt;
    // mallet swing + chisel jolt
    const rot = this.mallet.getData('rot') as number;
    this.tweens.killTweensOf(this.mallet);
    this.mallet.setRotation(rot - 1.5);
    this.tweens.add({ targets: this.mallet, rotation: rot - 0.75, duration: 60, yoyo: true, ease: 'Quad.easeIn' });
    this.tweens.add({ targets: this.tool, y: this.tip.y + 6, duration: 50, yoyo: true });
    const wx = this.bx + cxl, wy = this.by + cyl;
    this.sfx('chop', { pitch: 0.85 + tier * 0.15 + Math.random() * 0.08, volume: 0.7 });
    if (got) { this.sfx('clink', { pitch: 1 + tier * 0.25 + Math.min(this.combo, 6) * 0.06, volume: 0.45 }); this.shards.explode(Math.min(14, 3 + Math.ceil(got / 2)), wx, wy); this.dust.explode(5, wx, wy); }
    const label = hurt ? this.tt('ouch') : tier === 2 ? (this.combo > 1 ? `${this.tt('perfect')} ×${this.combo}` : this.tt('perfect')) : tier === 1 ? this.tt('good') : '';
    if (label) this.floatText(this.tip.x, this.tip.y - 70, label, hurt ? 0xff6a6a : tier === 2 ? FOCAL.gold : FOCAL.snow);
    if (hurt) {
      this.cameras.main.shake(160, 0.005); this.sfx('crunch', { pitch: 0.55, volume: 0.6 });
      this.juice.wobble(this.judgeImg, 8);
      if (now - this.ouchT > 6000) { this.ouchT = now; this.say(this.tt('j.ouch'), 2000); }
    } else if (tier === 2) this.juice.sparkle(wx, wy, 0xdff6ff, 4);
    if (!this.free) {
      const pr = this.target0 ? this.removedT / this.target0 : 1;
      this.pctPill.setLabel(`${Math.min(100, Math.round((pr / this.P.chNeed) * 100))}%`);
      if (pr >= this.P.chNeed) this.endChisel();
    }
  }
  private floatText(x: number, y: number, s: string, col: number): void {
    const t = this.add.text(x, y, s, { fontFamily: FONT_UI, fontSize: '34px', fontStyle: 'bold', color: hex(col), stroke: hex(FOCAL.ink), strokeThickness: 6 }).setOrigin(0.5).setDepth(D.tool + 2);
    this.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 700, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }
  private endChisel(): void {
    if (this.st !== 'chisel') return;
    this.st = 'freeze'; // transient: blocks input
    this.tip = null; this.fxG.clear(); this.doneBtn?.destroy(); this.doneBtn = undefined;
    this.tweens.add({ targets: [this.tool, this.mallet], alpha: 0, duration: 220, onComplete: () => { this.tool.setVisible(false).setAlpha(1); this.mallet.setVisible(false).setAlpha(1); } });
    if (!this.free) {
      // the last loose bits crack off
      let k = 0;
      for (let i = 0; i < GX * GY; i++) if (this.ice[i] && this.sd[i] > 4) {
        this.ice[i] = 0; const q = this.cellPt(i);
        this.apply({ k: 'chip', x: q.x, y: q.y, r: 13, rot: Math.random() * 6.28, i: i % 3, keep: false });
        if (k++ % 4 === 0) this.time.delayedCall(Math.random() * 300, () => this.shards.explode(2, this.bx + q.x, this.by + q.y));
      }
      this.edgeG.clear();
      this.sfx('crunch', { pitch: 1.1 }); this.pctPill.setLabel('100%');
    }
    const pr = this.strikes ? this.perfects / this.strikes : 1;
    const dmgN = this.free ? 0 : clamp(this.dmg / Math.max(20, this.target0 * 0.08));
    this.finishStage('chisel', this.free ? 0.75 + pr * 0.25 : (1 - dmgN) * 0.75 + pr * 0.25);
  }

  // ── 4. rasp: rub the rough rim smooth ────────────────────────────────────────────────────────
  private startRasp(): void {
    this.st = 'rasp'; this.activeTool('rasp');
    this.fresh(this.roughRT, roughKey(this.design)); this.replay(this.roughRT, false);
    this.roughRT.setVisible(true).setAlpha(0); this.tweens.add({ targets: this.roughRT, alpha: 1, duration: 400 });
    this.cells = []; for (let i = 0; i < GX * GY; i++) if (this.sd[i] > -40 && this.sd[i] < 8 && (this.ice[i] || this.sd[i] > 0) && this.cellPt(i).y > BH - BH * Math.min(1, this.level) + 6) this.cells.push(i);
    this.val = new Float32Array(GX * GY); for (const i of this.cells) this.val[i] = 1;
    this.prog = 0; this.useful = 0; this.stamps = 0;
    this.drawGuide(0);
    this.tool.setTexture(KEYS.rasp).setOrigin(0.5, 0.68).setVisible(false);
    this.setHint(this.tt('rasp')); this.pctPill.setLabel('0%');
  }
  private rub(x: number, y: number, first: boolean): void {
    const rasp = this.st === 'rasp', torch = !rasp && this.polTool === 'torch';
    const R = rasp ? (this.fast ? 70 : 38) : this.P.polR * (torch ? 1.25 : 1);
    const dx = x - this.lx, dy = y - this.ly, d = Math.hypot(dx, dy);
    if (!first && d < 3) return;
    const n = first ? 1 : Math.max(1, Math.ceil(d / (R * 0.5)));
    // circles (cloth) and reversals (rasp)
    if (!first) {
      const ang = Math.atan2(dy, dx); let da = Math.abs(ang - this.lastAng); if (da > Math.PI) da = 2 * Math.PI - da;
      this.moveD += d; if (da > 0.12 && da < 1.4) this.circleD += d;
      this.lastAng = ang;
      const dot = (dx * this.lastDx + dy * this.lastDy) / ((d * Math.hypot(this.lastDx, this.lastDy)) || 1);
      if (rasp && dot < -0.3) { this.sfx('grate', { pitch: 1.2 + Math.random() * 0.3, volume: 0.35 }); this.dust.explode(5, x, y); }
      this.lastDx = dx; this.lastDy = dy;
    }
    for (let k = 1; k <= n; k++) this.rubStamp(first ? x : this.lx + (dx * k) / n, first ? y : this.ly + (dy * k) / n, R, rasp, torch, first ? 0 : Math.atan2(dy, dx));
    this.lx = x; this.ly = y;
    if (rasp) this.tool.setVisible(true).setPosition(x, y).setAngle(55 + clamp(dx, -12, 12));
    else if (torch) { this.tool.setVisible(true).setPosition(x + 10, y - 20).setAngle(20); this.flame?.setVisible(true).setPosition(x, y); this.steam.emitParticleAt(x, y, 1); }
    else this.tool.setVisible(true).setPosition(x, y).setAngle(Math.sin(this.time.now / 80) * 8);
    if (this.time.now - this.sndT > (rasp ? 200 : 150)) {
      this.sndT = this.time.now;
      if (rasp) this.sfx('sand', { pitch: 1 + Math.random() * 0.3, volume: 0.3 });
      else if (torch) this.sfx('hiss', { pitch: 1.4, volume: 0.2 });
      else { this.sfx('sparkle', { pitch: 0.9 + this.prog * 0.8, volume: 0.25 }); this.twinkle.explode(3, x + Phaser.Math.Between(-20, 20), y + Phaser.Math.Between(-20, 20)); }
    }
  }
  private rubStamp(wx: number, wy: number, R: number, rasp: boolean, torch: boolean, ang: number): void {
    const l = this.toLocal(wx, wy), rt = rasp ? this.roughRT : this.hazeRT;
    rt.stamp(KEYS.brush, undefined, l.x, l.y, { rotation: ang, scaleX: (R * (rasp ? 2.6 : 2.2)) / 64, scaleY: (R * (rasp ? 1.4 : 2.2)) / 64, alpha: rasp ? 0.55 : torch ? 0.5 : 0.3, blendMode: Phaser.BlendModes.ERASE });
    this.dirty.add(rt);
    const rate = rasp ? this.P.rasp : this.P.pol * (torch ? 1.7 : this.circleD > this.moveD * 0.4 ? 1.6 : 1);
    const x0 = Math.max(0, Math.floor((l.x - R) / G)), x1 = Math.min(GX - 1, Math.floor((l.x + R) / G)), y0 = Math.max(0, Math.floor((l.y - R) / G)), y1 = Math.min(GY - 1, Math.floor((l.y + R) / G));
    let hit = false;
    for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) {
      const i = yy * GX + xx, q = this.cellPt(i), dd = Math.hypot(q.x - l.x, q.y - l.y);
      if (dd > R || this.val[i] <= 0) continue;
      const before = this.val[i]; this.val[i] = Math.max(0, before - rate * (1 - dd / (R * 1.4)));
      hit = true;
    }
    this.stamps++; if (hit) this.useful++;
  }
  private measure(): number {
    let n = 0; for (const i of this.cells) if (this.val[i] < 0.3) n++;
    return this.cells.length ? n / this.cells.length : 1;
  }
  private endRasp(): void {
    this.st = 'freeze'; this.tool.setVisible(false);
    // the edge snaps clean: the carved sculpture, keeping real dents and a short block
    this.fresh(this.carveRT, inKey(this.design)); this.replay(this.carveRT, true);
    this.tweens.add({ targets: this.roughRT, alpha: 0, duration: 350, onComplete: () => this.roughRT.setVisible(false) });
    this.shine.setAlpha(0.7); this.tweens.add({ targets: this.shine, alpha: 0, duration: 600 });
    this.sfx('magic', { pitch: 1.1 }); this.juice.pop(this.sc, 0.03);
    for (let i = 0; i < 10; i++) { const p = this.pts[Math.floor(Math.random() * this.pts.length)]; this.time.delayedCall(i * 60, () => this.twinkle.explode(4, this.bx + p.x, this.by + p.y)); }
    this.finishStage('rasp', clamp(0.35 + (this.stamps ? this.useful / this.stamps : 1) * 0.8, 0.3, 1));
  }

  // ── 5. engraver: trace the dotted details ────────────────────────────────────────────────────
  private startEngrave(): void {
    this.st = 'engrave'; this.activeTool('engraver');
    this.strokes = details(this.design).map((s) => s.map((p) => ({ x: this.cx + p.x, y: this.cy + p.y })));
    this.sIdx = 0; this.on = 0; this.off = 0; this.nextStroke();
    this.tool.setTexture(KEYS.engraver).setOrigin(0.5, 1).setVisible(false);
    this.setHint(this.tt('engrave'));
  }
  private nextStroke(): void {
    const s = this.strokes[this.sIdx];
    this.covered = new Uint8Array(s ? s.length : 0); this.coveredN = 0; this.lastCut = null; this.dotsDirty = true;
    this.pctPill.setLabel(`${Math.min(this.sIdx + 1, this.strokes.length)}/${this.strokes.length}`);
  }
  private drawDots(): void {
    const g = this.guideG; g.clear();
    this.strokes.forEach((s, k) => {
      if (k < this.sIdx) return;
      for (let i = 0; i < s.length; i += 2) {
        if (k === this.sIdx && this.covered[i]) continue;
        if (k === this.sIdx) { g.fillStyle(0x0b2a5a, 0.35); g.fillCircle(s[i].x + 1, s[i].y + 2, 5); g.fillStyle(0xffffff, 0.95); g.fillCircle(s[i].x, s[i].y, 3.6); }
        else { g.fillStyle(0xffffff, 0.3); g.fillCircle(s[i].x, s[i].y, 2.2); }
      }
    });
  }
  private engraveAdvance(dt: number, flush: boolean): void {
    const k = flush ? 1 : 1 - Math.exp(-dt / (this.fast ? 20 : 45));
    const nx = this.chx + (this.tx - this.chx) * k, ny = this.chy + (this.ty - this.chy) * k, d = Math.hypot(nx - this.chx, ny - this.chy);
    if (d > 0.5) { const n = Math.max(1, Math.ceil(d / 5)); for (let i = 1; i <= n && this.down; i++) this.engraveSample(this.chx + ((nx - this.chx) * i) / n, this.chy + ((ny - this.chy) * i) / n); }
    this.chx = nx; this.chy = ny;
    this.tool.setPosition(nx, ny).setAngle(22);
  }
  private engraveSample(px: number, py: number): void {
    const s = this.strokes[this.sIdx]; if (!s || this.st !== 'engrave' || !this.down) return;
    const tol = this.P.engTol;
    let best = 1e9, bi = 0;
    for (let i = 0; i < s.length; i++) { const d = Math.hypot(s[i].x - px, s[i].y - py); if (d < best) { best = d; bi = i; } }
    if (best > tol) { this.off++; this.lastCut = null; return; }
    this.on++;
    for (let i = 0; i < s.length; i++) if (!this.covered[i] && Math.hypot(s[i].x - px, s[i].y - py) <= tol * 0.9) { this.covered[i] = 1; this.coveredN++; this.dotsDirty = true; }
    const sx = px + (s[bi].x - px) * 0.75, sy = py + (s[bi].y - py) * 0.75;
    if (this.lastCut && Math.hypot(sx - this.lastCut.x, sy - this.lastCut.y) < tol * 2) {
      const g = this.engraveG;
      g.lineStyle(6, 0x0b3a78, 0.45); g.lineBetween(this.lastCut.x + 1, this.lastCut.y + 2, sx + 1, sy + 2);
      g.lineStyle(2.4, 0xf6fdff, 0.95); g.lineBetween(this.lastCut.x, this.lastCut.y, sx, sy);
      if (Math.random() < 0.2) this.dust.emitParticleAt(sx, sy, 1);
    }
    this.lastCut = { x: sx, y: sy };
    if (this.time.now - this.sndT > 110) { this.sndT = this.time.now; this.sfx('scrape', { pitch: 1.7 + Math.random() * 0.3, volume: 0.22 }); }
    if (this.coveredN / s.length >= this.P.engNeed) {
      this.sfx('ding', { pitch: 1 + this.sIdx * 0.12, volume: 0.5 });
      // the finished line settles into a clean groove
      const g = this.engraveG;
      g.lineStyle(6, 0x0b3a78, 0.4); g.beginPath(); s.forEach((p, i) => (i ? g.lineTo(p.x + 1, p.y + 2) : g.moveTo(p.x + 1, p.y + 2))); g.strokePath();
      g.lineStyle(2.4, 0xf6fdff, 0.95); g.beginPath(); s.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.strokePath();
      for (let i = 0; i < s.length; i += 4) this.twinkle.explode(1, s[i].x, s[i].y);
      this.sIdx++; this.down = false; this.tool.setVisible(false);
      if (this.sIdx >= this.strokes.length) this.endEngrave(); else this.nextStroke();
    }
  }
  private endEngrave(): void {
    this.st = 'freeze'; this.guideG.clear();
    this.carveRT.draw(this.engraveG, -this.bx, -this.by); this.carveRT.render();
    this.engraveG.clear();
    this.finishStage('engrave', clamp((this.on + this.off ? this.on / (this.on + this.off) : 1) * 1.1));
  }

  // ── 6. polish: cloth (circles) or blow-torch (keep moving) ───────────────────────────────────
  private startPolish(): void {
    this.st = 'polish'; this.polTool = 'cloth'; this.activeTool('cloth');
    this.fresh(this.hazeRT, this.free ? KEYS.hazeFree : hazeKey(this.design)); this.replay(this.hazeRT, !this.free);
    this.hazeRT.setVisible(true).setAlpha(0); this.tweens.add({ targets: this.hazeRT, alpha: 1, duration: 400 });
    this.cells = []; for (let i = 0; i < GX * GY; i++) if (this.ice[i] && (this.free || this.sd[i] < -4)) this.cells.push(i);
    this.val = new Float32Array(GX * GY); for (const i of this.cells) this.val[i] = 1;
    this.prog = 0; this.circleD = 0; this.moveD = 0; this.drips = 0;
    this.flame = this.add.image(0, 0, LOOK_TEX.bloom).setDisplaySize(150, 150).setTint(0xff8a3a).setBlendMode(Phaser.BlendModes.ADD).setDepth(D.tool - 1).setVisible(false);
    this.setHint(this.tt('polish')); this.pctPill.setLabel('0%');
  }
  private polishTool(): void {
    const torch = this.polTool === 'torch';
    this.tool.setTexture(torch ? KEYS.torch : KEYS.cloth).setOrigin(0.5, torch ? 1 : 0.5);
  }
  private torchTick(): void {
    if (this.polTool !== 'torch' || !this.down) { this.flame?.setVisible(false); return; }
    this.flame?.setAlpha(0.5 + Math.random() * 0.3);
    if (Math.hypot(this.lx - this.anchor.x, this.ly - this.anchor.y) > 26) { this.anchor = { x: this.lx, y: this.ly }; this.anchorT = this.time.now; return; }
    if (this.time.now - this.anchorT > 800) {
      this.anchorT = this.time.now; this.drips++;
      const g = this.engraveG, x = this.lx, y = this.ly;
      g.fillStyle(0x9fd4ff, 0.8); g.fillEllipse(x, y + 8, 14, 22); g.fillStyle(0xffffff, 0.8); g.fillCircle(x - 2, y + 3, 3);
      this.sfx('sizzle', { volume: 0.5 }); this.steam.explode(8, x, y); this.floatText(x, y - 50, this.tt('melt'), 0xff9a6a);
      if (this.drips === 1) this.say(this.tt('j.melt'), 2000);
    }
  }
  private endPolish(): void {
    this.st = 'freeze'; this.down = false; this.tool.setVisible(false); this.flame?.setVisible(false);
    this.sfx('whoosh', { pitch: 1.4 }); this.sfx('chime', { pitch: 1.2 });
    this.tweens.add({ targets: this.hazeRT, alpha: 0, duration: 500 });
    this.tweens.add({ targets: this.shine, alpha: 0.32, duration: 500 });
    if (this.sheenImg) {
      this.sheenImg.setVisible(true).setAlpha(1);
      const o = { t: 0 };
      this.tweens.add({ targets: o, t: 1, duration: 850, ease: 'Sine.easeInOut', onUpdate: () => this.sheenDraw(o.t), onComplete: () => this.sheenImg?.setVisible(false) });
    }
    for (let k = 0; k < 12; k++) this.time.delayedCall(k * 60, () => {
      const xs = this.cells.filter((i) => Math.abs(this.cellPt(i).x - (k / 11) * BW) < G);
      for (let j = 0; j < 3 && xs.length; j++) { const q = this.cellPt(xs[Math.floor(Math.random() * xs.length)]); this.twinkle.explode(2, this.bx + q.x, this.by + q.y); }
    });
    const circ = this.moveD ? this.circleD / this.moveD : 0;
    this.finishStage('polish', this.polTool === 'torch' ? 1 - this.drips * 0.12 : 0.7 + clamp(circ * 1.6) * 0.3);
  }

  // ── 7. lanterns ──────────────────────────────────────────────────────────────────────────────
  private startLight(): void {
    this.st = 'light';
    this.tweens.add({ targets: this.tray, y: this.trayY + 200, alpha: 0, duration: 400 });
    const base = this.cy + BH / 2 + 46;
    [-230, -115, 0, 115, 230].forEach((dx, i) => {
      const x = this.cx + dx, y = base + (dx === 0 ? 16 : 0);
      const body = this.add.image(x, y + 30, KEYS.lantern).setOrigin(0.5, 1).setScale(dx === 0 ? 0.85 : 0.72).setDepth(D.lantern).setTint(0x7a7a96).setAlpha(0);
      const glow = this.add.image(x, y - 38, LOOK_TEX.bloom).setDisplaySize(200, 200).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(D.lantern + 1);
      this.tweens.add({ targets: body, y, alpha: 1, duration: 380, delay: i * 70, ease: 'Back.easeOut' });
      this.lanterns.push({ x, y: y - 36, body, glow, ci: i, on: 0 });
    });
    this.lightBtn = pill(this, W / 2, this.trayY, this.tt('lightBtn'), () => this.lightUp(), { icon: '🏮', width: 320, fill: FOCAL.pine, alpha: 0.95 });
    this.lightBtn.setDepth(D.tray + 1);
    this.setHint(this.tt('light')); this.pctPill.setLabel('');
  }
  private tapLantern(x: number, y: number): void {
    const L = this.lanterns.find((l) => Math.hypot(l.x - x, l.y - y) < 60);
    if (!L) return;
    if (L.on) L.ci = (L.ci + 1) % PALETTE.length;
    this.tweens.add({ targets: L, on: 1, duration: 260 });
    this.juice.pop(L.body, 0.18); this.twinkle.explode(6, L.x, L.y);
    this.sfx('chime', { pitch: 0.8 + L.ci * 0.12, volume: 0.5 });
  }
  private lightUp(): void {
    if (this.st !== 'light' || this.litOn) return;
    this.litOn = true; this.lightBtn?.destroy(); this.lightBtn = undefined; this.setHint('');
    this.lanterns.forEach((L, i) => this.time.delayedCall(i * (this.fast ? 60 : 170), () => { this.tweens.add({ targets: L, on: 1, duration: 300 }); this.sfx('chime', { pitch: 0.8 + i * 0.16, volume: 0.5 }); this.juice.sparkle(L.x, L.y, PALETTE[L.ci], 8); }));
    this.baseGlow = this.add.image(this.cx, this.cy + BH / 2, LOOK_TEX.bloom).setDisplaySize(620, 440).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(D.shadow + 0.5);
    this.tweens.add({ targets: this.baseGlow, alpha: 0.6, duration: 900 });
    this.tweens.add({ targets: this.litImg, alpha: 0.5, duration: 900 });
    this.time.addEvent({ delay: 240, repeat: 12, callback: () => { const i = this.cells[Math.floor(Math.random() * this.cells.length)]; if (i !== undefined) { const q = this.cellPt(i); this.juice.sparkle(this.bx + q.x, this.by + q.y, this.litColor(), 3); } } });
    this.time.delayedCall(this.fast ? 500 : 900, () => this.say(this.tt('j.lit'), 1800));
    this.time.delayedCall(this.P.showMs + 600, () => this.startPhoto());
  }
  private litColor(): number {
    const cols = this.lanterns.map((l) => PALETTE[l.ci]), n = cols.length || 1, q = ((this.litT % n) + n) % n, i = Math.floor(q);
    return cols.length ? lerpC(cols[i], cols[(i + 1) % n], q - i) : 0xffffff;
  }

  // ── 8. photo → framed card → gallery ─────────────────────────────────────────────────────────
  private startPhoto(): void {
    this.st = 'photo';
    const g = this.fxG, x0 = this.cx - 300, y0 = this.by - 40, x1 = this.cx + 300, y1 = this.cy + BH / 2 + 110, L = 50;
    g.clear(); g.lineStyle(6, 0xffffff, 0.9);
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) { g.lineBetween(x, y, x + sx * L, y); g.lineBetween(x, y, x, y + sy * L); }
    g.fillStyle(0xff4a4a, 1); g.fillCircle(x0 + 30, y0 + 30, 9);
    g.setAlpha(0); this.tweens.add({ targets: g, alpha: 1, duration: 300 });
    this.setHint(this.tt('photo'));
  }
  private takePhoto(): void {
    this.st = 'end'; this.setHint('');
    this.fxG.clear();
    const flash = this.add.rectangle(W / 2, H / 2, W, H, 0xffffff, 1).setDepth(D.card - 1);
    this.tweens.add({ targets: flash, alpha: 0, duration: 500, onComplete: () => flash.destroy() });
    this.sfx('switch', { volume: 0.8 }); this.sfx('pop', { pitch: 1.4 });
    // score
    let ws = 0, sum = 0; for (const s of this.flow) if (this.ratings[s] !== undefined) { ws += WEIGHT[s]; sum += WEIGHT[s] * this.ratings[s]!; }
    this.quality = ws ? sum / ws : 1;
    const score = Math.round(this.quality * 100) / 10, tier = tierOf(this.quality), col = this.litColor();
    this.hue = this.lanterns.length ? this.lanterns[Math.floor(this.litT) % this.lanterns.length].ci : 0;
    // the framed card
    const card = this.add.container(W / 2, H / 2 - 30).setDepth(D.card).setAlpha(0).setScale(0.6).setAngle(-8);
    const g = this.add.graphics();
    g.fillStyle(0x10183a, 0.35); g.fillRoundedRect(-222, -282, 452, 572, 18);
    g.fillStyle(0xfffaf0, 1); g.fillRoundedRect(-230, -290, 460, 572, 18);
    g.fillGradientStyle(0x141c52, 0x141c52, 0x3a4a8c, 0x3a4a8c, 1); g.fillRect(-204, -264, 408, 420);
    g.fillStyle(col, 0.22); g.fillEllipse(0, 120, 380, 90);
    const k = 0.68, im = this.add.image(0, -58, this.carveRT.texture).setScale(k), lit = this.add.image(0, -58, this.carveRT.texture).setScale(k).setBlendMode(Phaser.BlendModes.ADD).setTint(col).setAlpha(0.45);
    const name = this.free ? this.tt('d.free') : this.tt('d.' + this.design);
    const cap = this.add.text(0, 196, name, { fontFamily: FONT_UI, fontSize: '38px', fontStyle: 'bold', color: '#2a3050' }).setOrigin(0.5);
    const sc = this.add.text(0, 244, `${starStr(tier)}   ${this.tt('score')}: ${score.toFixed(1)}`, { fontFamily: FONT_UI, fontSize: '28px', color: '#b07a1a' }).setOrigin(0.5);
    card.add([g, im, lit, cap, sc]);
    this.tweens.add({ targets: card, alpha: 1, scale: 1, angle: -3, duration: 480, delay: 260, ease: 'Back.easeOut' });
    this.time.delayedCall(700, () => { this.say(`${this.tt('score')}: ${score.toFixed(1)}!  ${this.tt(this.free ? 'j.free' : `j.final.${tier}`)}`, 3000); this.judge.setDepth(D.card + 1); this.bubble.setDepth(D.card + 2); this.raiseBoard(score); });
    // save into the gallery
    if (this.free) this.book.free = [{ shape: encodeBits(this.ice), hue: this.hue, score }, ...(this.book.free ?? [])].slice(0, 4);
    else {
      this.book.made[this.design] = (this.book.made[this.design] ?? 0) + 1;
      this.book.gallery = [{ design: this.design, acc: Math.round(this.quality * 100) / 100, hue: this.hue, score }, ...this.book.gallery].slice(0, 8);
    }
    store.setChoreState('icesculpt', this.book);
    const hold = this.fast ? 900 : 2600;
    this.time.delayedCall(hold, () => {
      this.pctPill.setLabel(`${this.book.gallery.length + (this.book.free?.length ?? 0)}`);
      this.tweens.add({ targets: card, x: this.pctPill.x, y: this.pctPill.y, scale: 0.06, angle: 20, alpha: 0.4, duration: 600, ease: 'Cubic.easeIn',
        onComplete: () => { card.destroy(); this.juice.pop(this.pctPill, 0.3); this.sfx('ding', { pitch: 1.3 }); this.juice.sparkle(this.pctPill.x, this.pctPill.y, FOCAL.gold, 10); } });
      this.sfx('whoosh', { pitch: 1.2 });
      this.time.delayedCall(900, () => this.complete({ quality: this.quality }, this.book));
    });
  }
  private raiseBoard(score: number): void {
    const b = this.add.image(0, 0, KEYS.board).setOrigin(0.5, 1).setScale(0.8);
    const t = this.add.text(0, -76, score.toFixed(1), { fontFamily: FONT_UI, fontSize: '40px', fontStyle: 'bold', color: '#c8323a' }).setOrigin(0.5);
    const c = this.add.container(this.judge.x + 70, this.judge.y - 60, [b, t]).setDepth(D.card + 1).setAngle(8);
    this.tweens.add({ targets: c, y: this.judge.y - 170, duration: 420, ease: 'Back.easeOut' });
    this.sfx('tick', { pitch: 1.3 });
  }

  // ── input ────────────────────────────────────────────────────────────────────────────────────
  private onDown(x: number, y: number): void {
    this.down = true; this.lx = x; this.ly = y;
    const nearBlock = Math.abs(x - this.cx) < BW / 2 + 60 && Math.abs(y - this.cy) < BH / 2 + 60;
    switch (this.st) {
      case 'pour':
        this.pouring = true; this.tweens.add({ targets: this.bucket, angle: -62, duration: 220, ease: 'Back.easeOut' });
        break;
      case 'saw':
        if (this.seg && segDist(x - this.bx, y - this.by, this.seg[0], this.seg[1]) < 120) { this.sawing = true; this.lastSign = 0; this.strokeLen = 0; this.sawMove(x, y); }
        break;
      case 'chisel':
        if (nearBlock) this.chiselDown(x, y);
        else if (this.tip) { this.tip = null; this.fxG.clear(); this.tool.setVisible(false); this.mallet.setVisible(false); } // lift the chisel
        break;
      case 'rasp': if (nearBlock) { this.lastDx = 0; this.lastDy = 0; this.rub(x, y, true); } break;
      case 'polish': if (nearBlock) { this.polishTool(); this.anchor = { x, y }; this.anchorT = this.time.now; this.rub(x, y, true); } break;
      case 'engrave':
        if (nearBlock) { this.tx = x; this.ty = y; this.chx = x; this.chy = y; this.lastCut = null; this.tool.setVisible(true).setPosition(x, y); this.engraveSample(x, y); }
        break;
      case 'light': this.tapLantern(x, y); break;
      case 'photo': this.takePhoto(); break;
      default:
    }
  }
  private onMove(x: number, y: number): void {
    if (!this.down) return;
    if (this.st === 'saw' && this.sawing) this.sawMove(x, y);
    else if (this.st === 'rasp' || this.st === 'polish') this.rub(x, y, false);
    else if (this.st === 'engrave') { this.tx = x; this.ty = y; }
  }
  private onUp(): void {
    if (this.st === 'pour' && this.pouring) this.stopPour();
    if (this.st === 'engrave' && this.down) { this.engraveAdvance(0, true); this.lastCut = null; this.tool.setVisible(false); }
    if (this.st === 'rasp' || this.st === 'polish') { this.tool.setVisible(false); this.flame?.setVisible(false); }
    if (this.st === 'saw') { this.sawing = false; this.tool.setVisible(false); }
    this.down = false;
  }

  // ── frame ────────────────────────────────────────────────────────────────────────────────────
  update(time: number, delta: number): void {
    const dt = delta / 1000;
    if (this.st === 'pour') {
      this.pourTick(dt);
      if (this.pouring) this.pctPill.setLabel(`${Math.round(Math.min(1, this.level) * 100)}%`);
    } else if (this.st === 'chisel' && this.tip) {
      const ph = ((time - this.beat0) % this.period) / this.period, beat = Math.floor((time - this.beat0) / this.period), g = this.fxG;
      g.clear(); g.lineStyle(4, FOCAL.gold, 0.35 + ph * 0.6); g.strokeCircle(this.tip.x, this.tip.y, this.chR * (1 + 1.3 * (1 - ph)));
      g.lineStyle(2, 0xffffff, 0.5); g.strokeCircle(this.tip.x, this.tip.y, this.chR);
      if (beat !== this.lastBeat) { this.lastBeat = beat; this.sfx('tick', { pitch: 1.6, volume: 0.12 }); }
    } else if (this.st === 'rasp' && time - this.sndT < 400) {
      this.prog = this.measure();
      this.pctPill.setLabel(`${Math.round(Math.min(1, this.prog / this.P.raspNeed) * 100)}%`);
      if (this.prog >= this.P.raspNeed) this.endRasp();
    } else if (this.st === 'polish') {
      this.torchTick();
      if (time - this.sndT < 400) {
        this.prog = this.measure();
        this.shine.setAlpha(Math.min(0.3, this.prog * 0.35));
        this.pctPill.setLabel(`${Math.round(Math.min(1, this.prog / this.P.polNeed) * 100)}%`);
        if (this.prog >= this.P.polNeed) this.endPolish();
      }
    } else if (this.st === 'engrave') {
      if (this.down && this.tool.visible) this.engraveAdvance(delta, false);
      if (this.dotsDirty) { this.dotsDirty = false; this.drawDots(); }
    }
    if (this.lanterns.length) {
      if (this.litOn) this.litT += dt * 0.9;
      const col = this.litColor();
      if (this.litOn) { this.litImg.setTint(col); this.baseGlow?.setTint(col); }
      this.lanterns.forEach((l) => { const c = PALETTE[l.ci]; l.body.setTint(lerpC(0x7a7a96, c, l.on)); l.glow.setTint(c).setAlpha(0.85 * l.on * (0.9 + Math.sin(time / 180 + l.x) * 0.1)); });
    }
    if (this.dirty.size) { this.dirty.forEach((rt) => rt.render()); this.dirty.clear(); }
    this.expose();
  }

  private expose(): void {
    const w = window as unknown as { __icesculpt?: unknown };
    let next: Pt | null = null;
    if (this.st === 'chisel') {
      let best = -1e9, bi = -1;
      for (let i = 0; i < GX * GY; i++) if (this.ice[i] && (this.free || this.sd[i] > 8) && (this.free ? 1 : this.sd[i]) > best) { best = this.free ? 1 : this.sd[i]; bi = i; }
      if (bi >= 0) { const q = this.cellPt(bi); next = { x: Math.round(this.bx + q.x), y: Math.round(this.by + q.y) }; }
    }
    const seg = this.seg ? this.seg.map((p) => ({ x: Math.round(this.bx + p.x), y: Math.round(this.by + p.y) })) : null;
    w.__icesculpt = {
      state: this.st, done: this.st === 'end', H, fast: this.fast, free: this.free, design: this.design, flow: this.flow,
      block: { x: this.bx, y: this.by, w: BW, h: BH }, center: { x: this.cx, y: this.cy },
      cards: this.cards.map((c) => ({ id: c.id, x: c.x, y: c.y, locked: c.locked })),
      pour: { level: Math.round(this.level * 1000) / 1000, lo: 0.89, hi: 0.95, x: this.cx, y: this.cy },
      saw: { seg, cut: this.cut, cuts: this.plan.length, prog: Math.round((this.sawProg / this.sawNeed) * 100) / 100 },
      chisel: { next, tip: this.tip, dmg: this.dmg, removed: this.removedT, target: this.target0, need: this.P.chNeed },
      rasp: { prog: this.st === 'rasp' ? Math.round(this.prog * 100) / 100 : 0, path: this.st === 'rasp' ? this.pts.filter((_, i) => i % 3 === 0).map((p) => ({ x: Math.round(this.bx + p.x), y: Math.round(this.by + p.y) })) : [] },
      engrave: { idx: this.sIdx, n: this.strokes.length, on: this.on, off: this.off, stroke: this.st === 'engrave' ? (this.strokes[this.sIdx] ?? []).map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) : [] },
      polish: { pct: this.st === 'polish' ? Math.round(this.prog * 100) / 100 : 0, x: this.cx, y: this.cy, R: this.P.polR, tool: this.polTool },
      lanterns: this.lanterns.map((l) => ({ x: l.x, y: l.y, ci: l.ci })), lightBtn: this.lightBtn ? { x: this.lightBtn.x, y: this.lightBtn.y } : null,
      doneBtn: this.doneBtn ? { x: this.doneBtn.x, y: this.doneBtn.y } : null,
      ratings: this.ratings, quality: this.quality, made: this.book.made, gallery: this.book.gallery, freeGallery: this.book.free,
    };
  }
}
