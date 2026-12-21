import Phaser from 'phaser';
import { FOCAL, FONT_UI, hex, lerpColor } from '../../core/style';
import { paintFinish, type FinishOpts } from '../../core/look';

/**
 * Small shared kit for the dough chores (pelmeni + pryaniki): Canvas-2D painted props baked once into textures
 * at 1× (docs/PERF.md), live dough Graphics, a "Новое!" badge and a tap detector. No Phaser scene here.
 */
export type Ctx = CanvasRenderingContext2D;

export const rgba = (c: number, a = 1) => `rgba(${(c >> 16) & 255},${(c >> 8) & 255},${c & 255},${a})`;
export const darker = (c: number, k = 0.22) => lerpColor(c, 0x3a2418, k);
export const lighter = (c: number, k = 0.35) => lerpColor(c, 0xffffff, k);

/** Paint a canvas texture once (top-left origin, w×h world units × res). Returns the key. */
/** Warm kitchen finish baked once into every prop: lit top, cool-plum underside, soft lamp-tinted gradient, dry-brush flecks. */
export const KITCHEN_FINISH: FinishOpts = {
  relief: { hi: 0.2, lo: 0.24, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 48, grain: 0.03 },
  gradient: { stops: [[0, '#fff'], [0.6, 'rgb(250,240,232)'], [1, 'rgb(226,204,206)']], angle: 70 },
  brush: 0.04,
};

/** Paint a canvas texture once (top-left origin, w×h world units × res). Returns the key. `fin: false` skips the painterly finish. */
export function paint(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void, res = 1, repaint = false, fin: FinishOpts | false = KITCHEN_FINISH): string {
  const tex = scene.textures;
  if (tex.exists(key)) {
    if (!repaint) return key;
    tex.remove(key);
  }
  const ct = tex.createCanvas(key, Math.ceil(w * res), Math.ceil(h * res));
  if (!ct) return key;
  const c = ct.getContext();
  c.setTransform(res, 0, 0, res, 0, 0);
  c.lineJoin = 'round';
  c.lineCap = 'round';
  draw(c);
  if (fin) {
    c.setTransform(1, 0, 0, 1, 0, 0);
    paintFinish(c, ct.width, ct.height, { seed: key.length, ...fin });
  }
  ct.refresh();
  return key;
}

export function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
}
export function ell(c: Ctx, x: number, y: number, rx: number, ry: number): void {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, Math.PI * 2);
}
export function fill(c: Ctx, col: number, a = 1): void { c.fillStyle = rgba(col, a); c.fill(); }

/** Seeded random so baked art is stable. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** A little 5-petal folk flower (enamel decal). */
export function flower(c: Ctx, x: number, y: number, r: number, petal: number, middle = FOCAL.gold): void {
  c.fillStyle = rgba(FOCAL.pineLight);
  for (const s of [-1, 1]) { ell(c, x + s * r * 1.25, y + r * 0.55, r * 0.75, r * 0.32); c.fill(); }
  c.fillStyle = rgba(petal);
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
    ell(c, x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.5, r * 0.5); c.fill();
  }
  ell(c, x, y, r * 0.38, r * 0.38); fill(c, middle);
}

export interface BowlLook { body: number; rim: number; inside: number; petal: number; key: string }

/**
 * Enamel bowl seen a little from above: `<key>.bowlBack` (rim + interior) and `<key>.bowlFront` (body + decal).
 * 300×176 canvas; the rim center is at (150, 44) → draw both with origin (0.5, 44/176) at the same point,
 * contents go between them.
 */
export const BOWL = { w: 300, h: 176, rimY: 44, rx: 148, ry: 38 };
export function paintBowl(scene: Phaser.Scene, L: BowlLook): void {
  const { w, h, rimY, rx, ry } = BOWL, cx = w / 2;
  paint(scene, `${L.key}.bowlBack`, w, h, (c) => {
    ell(c, cx, rimY, rx, ry); fill(c, L.rim);
    ell(c, cx, rimY + 2, rx - 10, ry - 8); fill(c, darker(L.inside, 0.12));
    ell(c, cx, rimY + 6, rx - 16, ry - 13); fill(c, L.inside);
    ell(c, cx - 40, rimY - 6, 50, 8); fill(c, 0xffffff, 0.35);
  });
  paint(scene, `${L.key}.bowlFront`, w, h, (c) => {
    const body = () => {
      c.beginPath();
      c.moveTo(cx - rx, rimY);
      c.bezierCurveTo(cx - rx + 4, rimY + 80, cx - 90, h - 14, cx - 70, h - 12);
      c.lineTo(cx + 70, h - 12);
      c.bezierCurveTo(cx + 90, h - 14, cx + rx - 4, rimY + 80, cx + rx, rimY);
      c.ellipse(cx, rimY, rx, ry, 0, 0, Math.PI, false);
      c.closePath();
    };
    // foot
    rr(c, cx - 62, h - 22, 124, 18, 8); fill(c, darker(L.body, 0.18));
    body(); fill(c, L.body);
    // shadow on the right, highlight on the left
    c.save(); body(); c.clip();
    ell(c, cx + rx * 0.9, rimY + 70, 70, 110); fill(c, darker(L.body, 0.12), 0.8);
    ell(c, cx - rx * 0.55, rimY + 58, 18, 46); fill(c, 0xffffff, 0.45);
    c.restore();
    // rim band (front half)
    c.beginPath(); c.ellipse(cx, rimY, rx - 3, ry - 3, 0, 0.02, Math.PI - 0.02, false);
    c.lineWidth = 9; c.strokeStyle = rgba(L.rim); c.stroke();
    flower(c, cx + 6, rimY + 66, 15, L.petal);
    flower(c, cx - 56, rimY + 62, 9, L.petal);
    flower(c, cx + 62, rimY + 60, 9, L.petal);
  });
}

/** Wooden board with grain, knots, a lit bevel and flour dust. 600×420, origin center. */
export function paintBoard(scene: Phaser.Scene, key: string, w = 600, h = 420): void {
  paint(scene, key, w, h, (c) => {
    // soft contact shadow + thick edge
    ell(c, w / 2 + 6, h / 2 + 16, w / 2 - 2, h / 2 - 10); fill(c, 0x2b1620, 0.28);
    rr(c, 4, 14, w - 8, h - 16, 46); fill(c, 0x7a4524);
    rr(c, 4, 4, w - 8, h - 18, 46);
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#edb678'); g.addColorStop(0.5, '#dca064'); g.addColorStop(1, '#c4854e');
    c.fillStyle = g; c.fill();
    c.save(); rr(c, 4, 4, w - 8, h - 18, 46); c.clip();
    const r = rng(7);
    // long wavy grain lines in several tones
    for (let i = 0; i < 26; i++) {
      const y = 22 + i * ((h - 60) / 25) + r() * 6;
      c.strokeStyle = rgba(i % 3 ? 0xb87c46 : 0x9a6234, 0.28 + r() * 0.3); c.lineWidth = 1 + r() * 2.4;
      c.beginPath(); c.moveTo(10, y);
      c.bezierCurveTo(w * 0.3, y - 10 + r() * 20, w * 0.65, y + 10 - r() * 20, w - 10, y + r() * 8 - 4);
      c.stroke();
    }
    c.strokeStyle = rgba(0xfff0d0, 0.18); c.lineWidth = 1.2;
    for (let i = 0; i < 14; i++) {
      const y = 30 + r() * (h - 80);
      c.beginPath(); c.moveTo(20 + r() * 80, y); c.bezierCurveTo(w * 0.4, y - 6, w * 0.6, y + 6, w - 30 - r() * 80, y + 2); c.stroke();
    }
    // a couple of knots
    for (const [kx, ky] of [[w * 0.2, h * 0.3], [w * 0.78, h * 0.68]]) {
      for (let k = 4; k >= 1; k--) { ell(c, kx, ky, k * 9, k * 4.5); c.strokeStyle = rgba(0x8a5228, 0.3); c.lineWidth = 1.6; c.stroke(); }
      ell(c, kx, ky, 6, 3); fill(c, 0x7a4524, 0.6);
    }
    // lamp light from the top-left, cool shade bottom-right
    const lg = c.createRadialGradient(w * 0.3, h * 0.2, 10, w * 0.4, h * 0.4, w * 0.75);
    lg.addColorStop(0, 'rgba(255,226,160,0.4)'); lg.addColorStop(1, 'rgba(90,44,60,0.22)');
    c.fillStyle = lg; c.fillRect(0, 0, w, h);
    c.restore();
    // bevelled lit edge
    rr(c, 14, 10, w - 28, 8, 4); fill(c, 0xfff4d8, 0.4);
    // flour dust: soft clumps + fine specks
    for (let i = 0; i < 18; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      ell(c, w / 2 + Math.cos(a) * d * w * 0.4, h / 2 + Math.sin(a) * d * h * 0.38, 20 + r() * 34, 10 + r() * 20); fill(c, 0xfffaf0, 0.07 + r() * 0.06);
    }
    for (let i = 0; i < 260; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r());
      ell(c, w / 2 + Math.cos(a) * d * w * 0.43, h / 2 + Math.sin(a) * d * h * 0.41, 1 + r() * 3.5, 0.8 + r() * 2.4);
      fill(c, 0xfffdf6, 0.2 + r() * 0.5);
    }
  }, 1, false, { ...KITCHEN_FINISH, relief: { hi: 0.1, lo: 0.2, hiColor: 0xffe2a8, loColor: 0x5a2c3c, maxSeg: 30, grain: 0.02 }, brush: 0.02 });
}

/** Wooden rolling pin, horizontal. 520×60, origin center. */
export function paintPin(scene: Phaser.Scene, key: string): void {
  paint(scene, key, 520, 60, (c) => {
    for (const x of [6, 434]) {
      rr(c, x, 16, 80, 30, 15); fill(c, 0x9a6440);
      rr(c, x + 8, 20, 60, 8, 4); fill(c, 0xffffff, 0.25);
    }
    rr(c, 72, 4, 376, 52, 22); fill(c, 0xb97a48);
    rr(c, 72, 2, 376, 48, 22); fill(c, 0xe2b07a);
    rr(c, 92, 10, 336, 10, 5); fill(c, 0xffffff, 0.4);
    rr(c, 92, 38, 336, 6, 3); fill(c, 0xb97a48, 0.45);
  });
}

/** A lumpy dough ball (live Graphics). lump 0 = smooth, 1 = shaggy. */
export function drawBlob(g: Phaser.GameObjects.Graphics, rx: number, ry: number, lump: number, rot: number, col: number, specks = 0): void {
  g.clear();
  const pts = (k: number, dy: number) => {
    const out: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      const n = 1 + lump * (0.07 * Math.sin(5 * a + rot) + 0.04 * Math.sin(9 * a - rot * 1.7) + 0.02 * Math.sin(13 * a + 2));
      out.push(new Phaser.Math.Vector2(Math.cos(a) * rx * n * k, Math.sin(a) * ry * n * k + dy));
    }
    return out;
  };
  // soft contact shadow, darker underside, then stacked lighter layers toward the top-left = rounded volume
  g.fillStyle(0x5a2c3c, 0.18).fillEllipse(4, ry * 0.55, rx * 2.1, ry * 0.9);
  g.fillStyle(darker(col, 0.28), 1).fillPoints(pts(1, 6), true);
  g.fillStyle(darker(col, 0.1), 1).fillPoints(pts(1, 2), true);
  const layers = 7;
  for (let i = 0; i < layers; i++) {
    const t = i / (layers - 1);
    const k = 1 - t * 0.55;
    const pp = pts(k, 0).map((v) => new Phaser.Math.Vector2(v.x - rx * 0.16 * t, v.y - ry * 0.22 * t));
    g.fillStyle(t < 0.2 ? darker(col, 0.06) : lighter(col, (t - 0.2) * 0.5), 1).fillPoints(pp, true);
  }
  // lumpy creases while raw: thin curved shadow + highlight pairs
  if (lump > 0.05) {
    for (let i = 0; i < 6; i++) {
      const a = i * 2.3 + rot * 0.5, x = Math.cos(a) * rx * 0.5, y = Math.sin(a) * ry * 0.45;
      const w = 22 * lump + 6, h = 5 * lump + 2;
      g.fillStyle(darker(col, 0.2), lump * 0.55).fillEllipse(x, y + 2, w, h);
      g.fillStyle(lighter(col, 0.35), lump * 0.6).fillEllipse(x - 1, y - 1, w * 0.8, h * 0.6);
    }
  }
  // satin sheen, grows as the dough gets smooth
  g.fillStyle(0xffffff, 0.18 + 0.3 * (1 - lump)).fillEllipse(-rx * 0.32, -ry * 0.42, rx * 0.62, ry * 0.26);
  g.fillStyle(0xffffff, 0.25 + 0.35 * (1 - lump)).fillEllipse(-rx * 0.38, -ry * 0.46, rx * 0.22, ry * 0.09);
  // light dusting of flour (fine specks, not blobs)
  if (specks > 0) {
    for (let i = 0; i < 40; i++) {
      const a = i * 2.39996 + rot * 0.3, d = Math.sqrt(((i * 37) % 97) / 97) * 0.85;
      g.fillStyle(0xfffdf6, specks * (0.35 + ((i * 13) % 10) / 20)).fillCircle(Math.cos(a) * rx * d, Math.sin(a) * ry * d, 1 + (i % 3) * 0.7);
    }
  }
}

/** A rolled sheet of dough (live Graphics), soft wavy edge. */
export function drawSheet(g: Phaser.GameObjects.Graphics, rx: number, ry: number, col: number, seed = 1): void {
  g.clear();
  const pts = (grow: number, dy: number) => {
    const out: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * Math.PI * 2;
      const n = 1 + 0.035 * Math.sin(4 * a + seed) + 0.025 * Math.sin(7 * a + seed * 2);
      out.push(new Phaser.Math.Vector2(Math.cos(a) * (rx * n + grow), Math.sin(a) * (ry * n + grow) + dy));
    }
    return out;
  };
  g.fillStyle(darker(col, 0.2), 1).fillPoints(pts(0, 4), true);
  g.fillStyle(col, 1).fillPoints(pts(0, 0), true);
  g.fillStyle(0xffffff, 0.22).fillEllipse(-rx * 0.25, -ry * 0.35, rx * 0.9, ry * 0.4);
}

/** Gold "Новое!" pill that pops in, sparkles and fades. */
export function newBadge(scene: Phaser.Scene, x: number, y: number, text: string, hold = 2600): Phaser.GameObjects.Container {
  const txt = scene.add.text(0, 0, text, {
    fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.ink), align: 'center', wordWrap: { width: 560 },
  }).setOrigin(0.5);
  const w = txt.width + 46, h = txt.height + 22;
  const bg = scene.add.graphics();
  bg.fillStyle(0x9a6a10, 0.5).fillRoundedRect(-w / 2, -h / 2 + 4, w, h, h / 2);
  bg.fillStyle(FOCAL.gold, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  bg.fillStyle(0xffffff, 0.35).fillRoundedRect(-w / 2 + 14, -h / 2 + 5, w - 28, 8, 4);
  const c = scene.add.container(x, y, [bg, txt]).setDepth(2050).setScale(0.3).setAlpha(0);
  scene.tweens.add({ targets: c, scale: 1, alpha: 1, duration: 380, ease: 'Back.easeOut' });
  const sp = scene.add.particles(x, y, 'spark', {
    speed: { min: 60, max: 170 }, scale: { start: 0.55, end: 0 }, lifespan: 650, tint: FOCAL.gold, blendMode: 'ADD', emitting: false,
  }).setDepth(2051);
  sp.explode(14);
  scene.time.delayedCall(900, () => sp.destroy());
  if (hold > 0) {
    scene.tweens.add({ targets: c, alpha: 0, y: y - 24, delay: hold, duration: 500, onComplete: () => c.destroy() });
  }
  return c;
}

/** Small gold "Новое!" tag (stays) for a button / card. */
export function newTag(scene: Phaser.Scene, x: number, y: number, text: string): Phaser.GameObjects.Container {
  const txt = scene.add.text(0, 0, text, { fontFamily: FONT_UI, fontSize: '19px', fontStyle: 'bold', color: hex(FOCAL.ink) }).setOrigin(0.5);
  const w = txt.width + 18, h = 28;
  const bg = scene.add.graphics();
  bg.fillStyle(FOCAL.gold, 1).fillRoundedRect(-w / 2, -h / 2, w, h, h / 2);
  const c = scene.add.container(x, y, [bg, txt]).setDepth(960).setAngle(-8);
  scene.tweens.add({ targets: c, scale: 1.1, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return c;
}

/**
 * Tap detector: pointer down + up within 18 units → onTap. Ignores the back-button corner.
 * Returns a setter for the current tap handler.
 */
export function tapRouter(scene: Phaser.Scene, rows: { top: number; left: number }): { set(fn?: (x: number, y: number) => void): void } {
  let down: { x: number; y: number } | null = null;
  let fn: ((x: number, y: number) => void) | undefined;
  scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => { down = { x: p.x, y: p.y }; });
  scene.input.on('pointerup', (p: Phaser.Input.Pointer) => {
    const d = down;
    down = null;
    if (!d || Math.hypot(p.x - d.x, p.y - d.y) > 18) return;
    if (p.y < rows.top + 90 && p.x < rows.left + 120) return;
    fn?.(p.x, p.y);
  });
  return { set: (f) => { fn = f; } };
}

/** Steam puffs rising from a point (soft white dots). Returns the emitter (destroy or stop it yourself). */
export function steam(scene: Phaser.Scene, x: number, y: number, w: number, depth: number, freq = 160): Phaser.GameObjects.Particles.ParticleEmitter {
  return scene.add.particles(x, y, 'dot', {
    x: { min: -w / 2, max: w / 2 }, speedY: { min: -70, max: -40 }, speedX: { min: -12, max: 12 },
    scale: { start: 0.9, end: 2.4 }, alpha: { start: 0.38, end: 0 }, lifespan: 1700, frequency: freq, tint: 0xffffff,
  }).setDepth(depth);
}
