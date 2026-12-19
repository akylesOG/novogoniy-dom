import { lerpColor } from '../../core/style';

/** One thing inside a bowl: a diced cube or a pea. (u, v) live in the unit disc of the salad mound. */
export interface Bit { u: number; v: number; c: number; s: number; pea?: boolean }

export interface BowlKind {
  back: string;
  front: string;
  /** Rim-ellipse center as a fraction of the front image height (origin Y). */
  frontOriginY: number;
  /** Inner rim radii (design units, scale 1). */
  rx: number;
  ry: number;
  maxHeap: number;
}

export const ENAMEL: BowlKind = { back: 'olivier.bowlBack', front: 'olivier.bowlFront', frontOriginY: 44 / 210, rx: 150, ry: 30, maxHeap: 66 };
export const CRYSTAL: BowlKind = { back: 'olivier.crystalBack', front: 'olivier.crystalFront', frontOriginY: 38 / 250, rx: 136, ry: 28, maxHeap: 78 };

const MOUND_RAW = 0xe9d49a;
const MOUND_MIXED = 0xf4e6b8;
const MAYO = 0xfff6dc;

/**
 * A bowl seen slightly from above: back (interior) image, the salad mound (procedural), the mayo layer,
 * and the front body on top. Everything lives in one container whose origin is the rim center.
 */
export class Bowl {
  readonly c: Phaser.GameObjects.Container;
  readonly salad: Phaser.GameObjects.Graphics;
  readonly mayo: Phaser.GameObjects.Graphics;
  readonly front: Phaser.GameObjects.Image;
  bits: Bit[] = [];
  /** 0 = separate ingredients, 1 = mixed Olivier look. */
  blend = 0;

  constructor(scene: Phaser.Scene, x: number, y: number, readonly kind: BowlKind) {
    const back = scene.add.image(0, 0, kind.back).setScale(0.5);
    this.salad = scene.add.graphics();
    this.mayo = scene.add.graphics();
    this.front = scene.add.image(0, 0, kind.front).setOrigin(0.5, kind.frontOriginY).setScale(0.5);
    this.c = scene.add.container(x, y, [back, this.salad, this.mayo, this.front]);
  }

  get heap(): number {
    if (!this.bits.length) return 0;
    return Math.min(this.kind.maxHeap, 6 + this.bits.length * 0.42);
  }

  /** Mound ellipse in local coords. */
  dome() {
    const heap = this.heap;
    const ax = this.kind.rx * (0.95 - Math.min(1, heap / 40) * 0.13);
    const ay = this.kind.ry * 0.85 + heap * 0.75;
    const cy = -heap * 0.55;
    return { ax, ay, cy, top: cy - ay };
  }

  toLocal(wx: number, wy: number) {
    const s = this.c.scaleX;
    return { x: (wx - this.c.x) / s, y: (wy - this.c.y) / s };
  }

  toWorld(lx: number, ly: number) {
    const s = this.c.scaleX;
    return { x: this.c.x + lx * s, y: this.c.y + ly * s };
  }

  /** A random spot on the mound surface, in world coords (for things flying in). */
  randomLanding(): { x: number; y: number } {
    const d = this.dome();
    const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * 0.8;
    const ay = Math.max(d.ay, this.kind.ry * 1.2);
    return this.toWorld(Math.cos(a) * r * d.ax * 0.85, d.cy - Math.abs(Math.sin(a)) * r * ay * 0.6);
  }

  add(color: number, n: number, pea = false): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
      let v = Math.sin(a) * r;
      if (v > 0.5) v = 0.5 - (v - 0.5);
      this.bits.push({ u: Math.cos(a) * r, v, c: color, s: pea ? 6 : 6 + Math.random() * 2.5, pea });
    }
    this.redraw();
  }

  /** Swirl the contents (stirring). */
  swirl(rad: number): void {
    const cs = Math.cos(rad), sn = Math.sin(rad);
    for (const b of this.bits) {
      const u = b.u * cs - b.v * sn, v = b.u * sn + b.v * cs;
      b.u = u; b.v = v;
    }
    this.redraw();
  }

  redraw(): void {
    const g = this.salad;
    g.clear();
    if (!this.bits.length) return;
    const d = this.dome();
    const mound = lerpColor(MOUND_RAW, MOUND_MIXED, this.blend);
    const shade = lerpColor(mound, 0xb89a5a, 0.4);
    const { rx, ry } = this.kind;
    // level surface filling the bowl up to the rim (inner shadow under the rim, lit towards the front)
    g.fillStyle(lerpColor(shade, 0x5a2c3c, 0.35), 1).fillEllipse(0, 2, rx * 1.98, ry * 1.9);
    g.fillStyle(shade, 1).fillEllipse(0, 4, rx * 1.94, ry * 1.76);
    g.fillStyle(mound, 1).fillEllipse(0, 1, rx * 1.9, ry * 1.6);
    // the heap: soft shadow at its foot, layered dome (shadow side, body, warm lamp light, glossy spot)
    g.fillStyle(0x5a2c3c, 0.16).fillEllipse(d.ax * 0.04, d.cy + d.ay * 0.3, d.ax * 2.1, d.ay * 1.8);
    g.fillStyle(shade, 0.8).fillEllipse(0, d.cy + d.ay * 0.12, d.ax * 2.02, d.ay * 1.92);
    g.fillStyle(mound, 1).fillEllipse(-d.ax * 0.04, d.cy - d.ay * 0.04, d.ax * 1.92, d.ay * 1.82);
    g.fillStyle(lerpColor(mound, 0xfff2c8, 0.6), 0.55).fillEllipse(-d.ax * 0.2, d.cy - d.ay * 0.32, d.ax * 1.2, d.ay * 1.0);
    const sorted = [...this.bits].sort((a, b) => a.v - b.v);
    for (const b of sorted) {
      const x = b.u * d.ax * 0.88;
      const y = d.cy + b.v * d.ay * 0.86;
      // per-piece tone variation (stable per piece)
      const j = Math.sin(b.u * 91.7 + b.v * 53.3) * 0.5 + 0.5;
      const base = lerpColor(b.c, j > 0.5 ? 0xffffff : 0x3a2030, 0.06 + Math.abs(j - 0.5) * 0.3);
      const col = lerpColor(base, MOUND_MIXED, this.blend * 0.32);
      const s = b.s * (1 - this.blend * 0.12);
      const lit = Math.max(0, Math.min(1, 0.65 - (b.u * 0.35 + b.v * 0.35)));
      if (b.pea) {
        g.fillStyle(0x3a2030, 0.28).fillCircle(x + 1, y + 2, s);
        g.fillStyle(lerpColor(col, 0x1e3a14, 0.35), 1).fillCircle(x, y, s);
        g.fillStyle(col, 1).fillCircle(x - s * 0.1, y - s * 0.12, s * 0.82);
        g.fillStyle(0xffffff, 0.7).fillCircle(x - s * 0.38, y - s * 0.4, s * 0.27);
      } else {
        const r = s * 0.42;
        g.fillStyle(0x3a2030, 0.3).fillRoundedRect(x - s + 1.5, y - s + 2.5, s * 2, s * 2, r);
        g.fillStyle(lerpColor(col, 0x5a2c3c, 0.35), 1).fillRoundedRect(x - s, y - s, s * 2, s * 2, r);
        g.fillStyle(col, 1).fillRoundedRect(x - s, y - s, s * 1.8, s * 1.7, r);
        g.fillStyle(lerpColor(col, 0xfff2c8, 0.5), 0.5 + lit * 0.3).fillRoundedRect(x - s + 1.5, y - s + 1.2, s * 1.1, s * 0.6, s * 0.3);
        if (this.blend > 0.3) {
          g.fillStyle(MAYO, (this.blend - 0.3) * 0.6).fillRoundedRect(x - s, y - s, s * 2, s * 1.2, s * 0.45);
          g.fillStyle(0xffffff, (this.blend - 0.3) * 0.7).fillCircle(x - s * 0.35, y - s * 0.45, s * 0.22);
        }
      }
    }
    // creamy sheen over the whole mixed heap
    if (this.blend > 0.3) g.fillStyle(0xffffff, (this.blend - 0.3) * 0.22).fillEllipse(-d.ax * 0.25, d.cy - d.ay * 0.5, d.ax * 0.9, d.ay * 0.4);
  }

  /** Stamp a blob of mayo at local (x, y): an underlay + creamy top + tiny highlight → piped look. */
  stampMayo(x: number, y: number): void {
    this.mayo.fillStyle(0x8a6a48, 0.25).fillCircle(x + 1.5, y + 3.5, 8.5);
    this.mayo.fillStyle(0xe2cf9e, 1).fillCircle(x + 1, y + 2.5, 8.5);
    this.mayo.fillStyle(MAYO, 1).fillCircle(x, y, 7.5);
    this.mayo.fillStyle(0xffffff, 0.95).fillEllipse(x - 2.5, y - 3, 5, 3);
    this.mayo.fillStyle(0xffffff, 0.5).fillCircle(x + 2.5, y + 1, 1.2);
  }

  /** Take ~n bits out (for spooning into another bowl). */
  take(n: number): Bit[] {
    const out = this.bits.splice(0, Math.min(n, this.bits.length));
    this.redraw();
    return out;
  }
}
