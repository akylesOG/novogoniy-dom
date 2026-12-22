import Phaser from 'phaser';
import type { Juice } from '../../core/juice';
import type { PlayOpts } from '../../core/audio';
import { H, W } from '../../core/style';
import { pill, type Pill } from '../../core/ui';
import { blurKey, chunkBox, CHUNK, chunkKey, itemKey, KEYS, PH, PW } from './art';
import type { Item } from './data';

type Img = Phaser.GameObjects.Image;
export type DigSt = 'off' | 'brush' | 'polish' | 'chip' | 'free';
type Tool = 'pick' | 'chisel';
interface Chunk { ring: 'in' | 'out'; a: number; hits: number; gone: boolean; img: Img }
export interface DigHost { juice: Juice; sfx: (n: string, o?: PlayOpts) => void; tt: (k: string) => string; hint: (s: string) => void; top: number; bottom: number; fast: boolean }

const D = 100, CS = 20, GX = PW / CS, GY = PH / CS, ITEM_R = 70, SCALE = 1.12;

/**
 * Digging one find out of the ice (a close-up over the pond): brush the snow → polish the frost in circles → pick the thick outer blocks →
 * chisel the thin inner blocks around the find. Hitting the find itself scratches / cracks it. All objects are built once and reused.
 */
export class Dig {
  st: DigSt = 'off';
  tool: Tool = 'pick';
  chunks: Chunk[] = [];
  bumps = 0;
  snowPct = 0;
  frostPct = 0;
  readonly px = (W - PW) / 2;
  readonly py: number;
  readonly cx = W / 2;
  readonly cy: number;
  private snowCells = new Uint8Array(GX * GY);
  private frostCells = new Float32Array(GX * GY);
  private all: (Phaser.GameObjects.GameObject & { setVisible(v: boolean): unknown })[] = [];
  private snowRT: Phaser.GameObjects.RenderTexture;
  private frostRT: Phaser.GameObjects.RenderTexture;
  private brush: Img;
  private blur: Img;
  private sharp: Img;
  private dmgImg: Img;
  private hammer: Img;
  private bit: Img;
  private flakes: Phaser.GameObjects.Particles.ParticleEmitter;
  private chips: Phaser.GameObjects.Particles.ParticleEmitter;
  private btns: Record<Tool, Pill>;
  private mark: Phaser.GameObjects.Graphics;
  private done?: (bumps: number) => void;
  private lx = 0;
  private ly = 0;
  private lastAng = 0;
  private hasLast = false;
  private curl = 0;
  private sndT = 0;
  private hitT = 0;
  private dirty = false;
  private R: number;
  private need: number;

  constructor(private s: Phaser.Scene, private h: DigHost) {
    this.R = h.fast ? 100 : 54;
    this.need = h.fast ? 0.5 : 0.76;
    this.cy = Math.round(Phaser.Math.Clamp(H * 0.48, h.top + 215 + PH / 2, h.bottom - 170 - PH / 2));
    this.py = this.cy - PH / 2;
    const { px, py, cx, cy } = this, keep = <T extends (typeof this.all)[number]>(o: T): T => { this.all.push(o); return o; };
    keep(s.add.rectangle(W / 2, H / 2, W, H, 0x16244e, 0.62).setDepth(D));
    const g = keep(s.add.graphics().setDepth(D + 1));
    g.fillStyle(0x0c1740, 0.35); g.fillRoundedRect(px - 14, py + 6, PW + 28, PH + 28, 58);
    g.fillStyle(0xf4f8ff, 1); g.fillRoundedRect(px - 16, py - 16, PW + 32, PH + 32, 58);
    keep(s.add.image(px, py, KEYS.ice).setOrigin(0).setDepth(D + 2));
    for (const [d, al] of [[620, 0.7], [400, 0.9]]) keep(s.add.image(cx, cy, 'glow').setDisplaySize(d, d).setTint(0x06203f).setAlpha(al).setDepth(D + 3)); // the pit
    const off = Math.random() * 6;
    for (const ring of ['out', 'in'] as const) {
      const b = chunkBox(ring), n = Math.round(Math.PI / CHUNK[ring].half);
      for (let i = 0; i < n; i++) {
        const a = off + i * CHUNK[ring].half * 2;
        this.chunks.push({ ring, a, hits: 0, gone: false, img: keep(s.add.image(cx, cy, chunkKey(ring, false)).setOrigin(-b.ox / b.w, 0.5).setRotation(a).setDepth(D + 4)) });
      }
    }
    this.blur = keep(s.add.image(cx, cy, '__DEFAULT').setDepth(D + 5));
    this.sharp = keep(s.add.image(cx, cy, '__DEFAULT').setDepth(D + 6));
    this.dmgImg = keep(s.add.image(cx, cy, KEYS.dmg).setDepth(D + 7));
    this.frostRT = keep(s.add.renderTexture(px, py, PW, PH).setOrigin(0).setDepth(D + 8));
    this.snowRT = keep(s.add.renderTexture(px, py, PW, PH).setOrigin(0).setDepth(D + 9));
    this.mark = keep(s.add.graphics().setDepth(D + 10));
    this.brush = s.add.image(0, 0, KEYS.brush).setVisible(false);
    this.bit = keep(s.add.image(0, 0, KEYS.chisel).setDepth(D + 11));
    this.hammer = keep(s.add.image(0, 0, KEYS.hammer).setDepth(D + 12));
    const em = (tint: number[], sx: number, sc: number) => s.add.particles(0, 0, KEYS.flake, {
      speedX: { min: -sx, max: sx }, speedY: { min: -300, max: -70 }, gravityY: 760, lifespan: 720, scale: { start: sc, end: 0.1 }, tint, emitting: false,
    }).setDepth(D + 13);
    this.flakes = em([0xffffff, 0xe4eeff, 0xbfd2f4], 150, 0.6);
    this.chips = em([0xdff6ff, 0x9fe0ee, 0xffffff], 230, 0.8);
    const by = h.bottom - 66, mk = (t: Tool, x: number, icon: string) => pill(s, x, by, h.tt('t.' + t), () => this.pickTool(t), { icon, width: 250, height: 92 });
    this.btns = { pick: mk('pick', W / 2 - 140, '⛏️'), chisel: mk('chisel', W / 2 + 140, '🔨') };
    this.close();
  }

  btnPos(t: Tool): { x: number; y: number } { return { x: this.btns[t].x, y: this.btns[t].y }; }
  chunkPos(c: Chunk): { x: number; y: number } { const k = CHUNK[c.ring], r = (k.r0 + k.r1) / 2; return { x: this.cx + Math.cos(c.a) * r, y: this.cy + Math.sin(c.a) * r }; }

  open(item: Item, done: (bumps: number) => void): void {
    this.all.forEach((o) => o.setVisible(true));
    this.done = done; this.bumps = 0; this.snowPct = this.frostPct = 0; this.hasLast = false; this.tool = 'pick'; this.hitT = 0;
    this.snowCells.fill(0); this.frostCells.fill(0);
    for (const c of this.chunks) { c.hits = 0; c.gone = false; c.img.setTexture(chunkKey(c.ring, false)).setAlpha(1).setPosition(this.cx, this.cy).setScale(1); }
    const rot = Phaser.Math.FloatBetween(-0.3, 0.3);
    this.blur.setTexture(blurKey(item)).setScale(SCALE).setRotation(rot).setAlpha(0.95);
    this.sharp.setTexture(itemKey(item)).setPosition(this.cx, this.cy).setScale(SCALE).setRotation(rot).setAlpha(0);
    this.dmgImg.setAlpha(0).setRotation(rot);
    this.hammer.setVisible(false); this.bit.setVisible(false); this.mark.clear();
    for (const [rt, key] of [[this.frostRT, KEYS.frost], [this.snowRT, KEYS.snow]] as const) {
      this.s.tweens.killTweensOf(rt); rt.setAlpha(1).clear(); rt.stamp(key, undefined, 0, 0, { originX: 0, originY: 0 }); rt.render();
    }
    this.st = 'brush'; this.h.hint(this.h.tt('brush'));
  }
  close(): void { this.st = 'off'; this.all.forEach((o) => o.setVisible(false)); this.showBtns(false); }
  private showBtns(v: boolean): void { this.btns.pick.setVisible(v); this.btns.chisel.setVisible(v); this.btns.pick.setAlpha(this.tool === 'pick' ? 1 : 0.6); this.btns.chisel.setAlpha(this.tool === 'chisel' ? 1 : 0.6); }

  // ── input (forwarded by the scene) ──
  down(x: number, y: number): void {
    this.hasLast = false; this.curl = 0;
    if (this.st === 'brush' || this.st === 'polish') this.stroke(x, y);
    else if (this.st === 'chip') this.strike(x, y);
  }
  move(x: number, y: number): void { if (this.st === 'brush' || this.st === 'polish') this.stroke(x, y); }
  up(): void { this.hasLast = false; }

  private stroke(x: number, y: number): void {
    if (x < this.px - 10 || x > this.px + PW + 10 || y < this.py - 10 || y > this.py + PH + 10) { this.hasLast = false; return; }
    const polish = this.st === 'polish';
    let w = 1;
    if (this.hasLast) {
      const dx = x - this.lx, dy = y - this.ly, d = Math.hypot(dx, dy);
      if (d < 3) return;
      const ang = Math.atan2(dy, dx);
      let da = ang - this.lastAng; if (da > Math.PI) da -= Math.PI * 2; else if (da < -Math.PI) da += Math.PI * 2;
      this.curl = this.curl * 0.8 + Math.abs(da); this.lastAng = ang;
      if (polish && !this.h.fast) w = Phaser.Math.Clamp(0.22 + this.curl * 0.9, 0.22, 1); // circles polish best
      const n = Math.max(1, Math.ceil(d / (this.R * 0.45)));
      for (let i = 1; i <= n; i++) this.stamp(this.lx + (dx * i) / n, this.ly + (dy * i) / n, w);
    } else this.stamp(x, y, w);
    this.lx = x; this.ly = y; this.hasLast = true;
    if (this.s.time.now - this.sndT > (polish ? 170 : 120)) {
      this.sndT = this.s.time.now;
      if (polish) { this.h.sfx('sparkle', { pitch: 0.9 + this.frostPct * 0.8, volume: 0.25 }); this.h.juice.sparkle(x, y, 0xdff6ff, 2); }
      else this.h.sfx('snowstep', { pitch: 1.1 + Math.random() * 0.3, volume: 0.45 });
    }
  }
  private stamp(wx: number, wy: number, w: number): void {
    const lx = wx - this.px, ly = wy - this.py, polish = this.st === 'polish', R = this.R;
    this.brush.setDisplaySize(R * 2.3, R * 2.3).setAlpha(polish ? 0.34 * w : 1);
    (polish ? this.frostRT : this.snowRT).erase(this.brush, lx, ly);
    this.dirty = true;
    if (!polish) this.flakes.emitParticleAt(wx, wy, 2);
    const x0 = Math.max(0, Math.floor((lx - R) / CS)), x1 = Math.min(GX - 1, Math.floor((lx + R) / CS));
    const y0 = Math.max(0, Math.floor((ly - R) / CS)), y1 = Math.min(GY - 1, Math.floor((ly + R) / CS));
    for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      const d = Math.hypot(cx * CS + CS / 2 - lx, cy * CS + CS / 2 - ly), i = cy * GX + cx;
      if (d > R * 0.9) continue;
      if (polish) this.frostCells[i] = Math.min(1, this.frostCells[i] + 0.3 * w * (this.h.fast ? 2.4 : 1) * (1 - d / (R * 1.4)));
      else this.snowCells[i] = 1;
    }
  }

  // ── pick / hammer + chisel ──
  private pickTool(t: Tool): void { if (this.st !== 'chip') return; this.tool = t; this.showBtns(true); this.h.hint(this.h.tt(t)); this.h.sfx('clink', { pitch: 0.8, volume: 0.4 }); this.drawMark(); }
  /** Dashed "keep out" ring round the find, brighter once it has been bumped. */
  private drawMark(): void {
    const g = this.mark; g.clear();
    if (this.st !== 'chip') return;
    g.lineStyle(4, this.bumps ? 0xffb27a : 0xfff0c8, 0.75);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; g.beginPath(); g.arc(this.cx, this.cy, ITEM_R + 5, a, a + 0.24); g.strokePath(); }
  }
  private strike(x: number, y: number): void {
    const dx = x - this.cx, dy = y - this.cy, r = Math.hypot(dx, dy), now = this.s.time.now;
    if (r > 262 || now < this.hitT) return;
    this.hitT = now + 170;
    const pick = this.tool === 'pick', tool = this.hammer;
    this.s.tweens.killTweensOf(tool);
    if (pick) tool.setTexture(KEYS.pick).setOrigin(0.03, 0.36).setPosition(x, y).setAngle(38);
    else { this.bit.setPosition(x, y).setOrigin(0.5, 0.98).setAngle(24).setAlpha(1).setVisible(true); tool.setTexture(KEYS.hammer).setOrigin(0.1, 0.3).setPosition(x + 66, y - 186).setAngle(-30); }
    tool.setVisible(true).setAlpha(1);
    this.s.tweens.add({ targets: tool, angle: pick ? -8 : 14, duration: 75, ease: 'Cubic.easeIn', onComplete: () => this.land(x, y, r, Math.atan2(dy, dx), pick) });
    this.s.tweens.add({ targets: [tool, this.bit], alpha: 0, delay: 230, duration: 160 });
  }
  private land(x: number, y: number, r: number, a: number, pick: boolean): void {
    if (this.st !== 'chip') return;
    const { h } = this;
    if (r < (pick ? ITEM_R + 26 : ITEM_R)) { // bumped the treasure
      this.bumps++;
      h.sfx('clink', { pitch: 0.55 }); h.sfx('wrong', { volume: 0.5 });
      h.juice.wobble(this.sharp, 10); h.juice.floatText(x, y - 30, h.tt('ouch'), 0xffc890);
      this.s.tweens.add({ targets: this.dmgImg, alpha: Math.min(0.9, this.bumps * 0.45), duration: 150 });
      this.drawMark();
      return;
    }
    const near = (c: Chunk) => Math.abs(Phaser.Math.Angle.Wrap(a - c.a));
    const ring = r < CHUNK.in.r1 + 1 ? 'in' : 'out';
    const c = this.chunks.filter((k) => k.ring === ring && !k.gone && near(k) <= CHUNK[ring].half + 0.06).sort((p, q) => near(p) - near(q))[0];
    if (!c) { h.sfx('tap', { pitch: 0.7, volume: 0.4 }); this.chips.explode(3, x, y); return; }
    if (pick !== (ring === 'out')) { h.sfx('clink', { pitch: 1.6, volume: 0.5 }); this.chips.explode(2, x, y); h.hint(h.tt(pick ? 'pickClose' : 'chiselThick')); h.juice.pop(this.btns[pick ? 'chisel' : 'pick'], 0.1); return; }
    c.hits++;
    if (c.hits < (h.fast ? 1 : 2)) {
      c.img.setTexture(chunkKey(ring, true)); this.chips.explode(7, x, y); h.sfx(pick ? 'crunch' : 'clink', { pitch: 0.95 + Math.random() * 0.2, volume: 0.8 });
      return;
    }
    c.gone = true;
    h.sfx('crunch', { pitch: pick ? 0.8 : 1.25 }); h.sfx('crackle', { volume: 0.6 });
    this.chips.explode(pick ? 20 : 12, x, y); h.juice.puff(x, y, 0xffffff, 5);
    const k = pick ? 60 : 34;
    this.s.tweens.add({ targets: c.img, x: this.cx + Math.cos(c.a) * k, y: this.cy + Math.sin(c.a) * k + 24, alpha: 0, duration: 340, ease: 'Cubic.easeOut' });
    if (this.chunks.every((q) => q.gone)) this.free();
    else if (pick && this.chunks.every((q) => q.gone || q.ring === 'in')) { h.hint(h.tt('chisel')); h.sfx('ding'); h.juice.pop(this.btns.chisel, 0.14); }
  }
  private free(): void {
    this.st = 'free'; this.mark.clear(); this.showBtns(false);
    const { h, sharp } = this;
    h.hint(''); h.sfx('pop', { pitch: 1.1 }); h.sfx('magic', { volume: 0.7 });
    this.chips.explode(26, this.cx, this.cy); h.juice.sparkle(this.cx, this.cy, 0xdff6ff, 16);
    this.s.tweens.killTweensOf(this.sharp);
    this.s.tweens.add({ targets: [sharp, this.dmgImg], y: this.cy - 40, scale: 1.7, rotation: 0, duration: 520, ease: 'Back.easeOut', onComplete: () => this.done?.(this.bumps) });
  }

  update(): void {
    if (this.st === 'off') return;
    if (this.dirty) { this.dirty = false; this.snowRT.render(); this.frostRT.render(); }
    if (this.st === 'brush') {
      let n = 0; for (const c of this.snowCells) n += c;
      if ((this.snowPct = n / this.snowCells.length) >= this.need) {
        this.st = 'polish'; this.hasLast = false; this.h.sfx('whoosh', { pitch: 1.2 }); this.flakes.explode(30, this.cx, this.cy); this.h.hint(this.h.tt('polish'));
        this.s.tweens.add({ targets: this.snowRT, alpha: 0, duration: 420 });
      }
    } else if (this.st === 'polish') {
      let n = 0; for (const c of this.frostCells) if (c >= 0.7) n++;
      this.frostPct = n / this.frostCells.length;
      let sum = 0, m = 0; // clarity over the find itself
      for (let y = 9; y < 17; y++) for (let x = 9; x < 17; x++) { sum += this.frostCells[y * GX + x]; m++; }
      const k = Phaser.Math.Clamp((sum / m - 0.3) / 0.5, 0, 1);
      this.sharp.setAlpha(k); this.blur.setAlpha(0.95 * (1 - k));
      if (this.frostPct >= this.need) {
        this.st = 'chip'; this.sharp.setAlpha(1); this.blur.setAlpha(0);
        this.s.tweens.add({ targets: this.frostRT, alpha: 0, duration: 420 });
        this.h.sfx('chime'); this.h.juice.sparkle(this.cx, this.cy, 0xdff6ff, 16); this.h.hint(this.h.tt('pick')); this.showBtns(true); this.drawMark();
      }
    }
  }
}
