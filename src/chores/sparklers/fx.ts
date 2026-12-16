import Phaser from 'phaser';

/**
 * A fixed pool of Images driven by our own tiny physics on the scene's game clock.
 * Nothing is created or destroyed after construction: spawn() reuses a dead slot, or the oldest live one when full.
 */
export interface Part {
  img: Phaser.GameObjects.Image;
  alive: boolean;
  x: number; y: number; vx: number; vy: number;
  /** velocity damping per second (v *= exp(-drag·dt)) */
  drag: number;
  /** gravity, units/s² */
  g: number;
  life: number; age: number;
  /** scale start → end (multiplies sx / sy) */
  s0: number; s1: number;
  sx: number; sy: number;
  a0: number;
  /** alpha curve exponent: alpha = a0 · (1 − t)^fade */
  fade: number;
  /** 0..1 random flicker */
  twinkle: number;
  spin: number;
  /** confetti flip speed (rad/s), 0 = none */
  flip: number;
  /** horizontal sway amplitude (units/s) for confetti */
  sway: number;
  phase: number;
}

export interface SpawnOpts {
  x: number; y: number; vx?: number; vy?: number; drag?: number; g?: number; life: number;
  s0?: number; s1?: number; sx?: number; sy?: number; a0?: number; fade?: number; twinkle?: number;
  spin?: number; flip?: number; sway?: number; tint?: number; angle?: number;
}

export class Pool {
  readonly parts: Part[] = [];
  private cursor = 0;
  private live = 0;

  constructor(scene: Phaser.Scene, key: string, size: number, depth: number, blend: Phaser.BlendModes | number = Phaser.BlendModes.ADD) {
    for (let i = 0; i < size; i++) {
      const img = scene.add.image(-100, -100, key).setDepth(depth).setBlendMode(blend).setVisible(false).setActive(false);
      this.parts.push({
        img, alive: false, x: 0, y: 0, vx: 0, vy: 0, drag: 0, g: 0, life: 1, age: 0, s0: 1, s1: 1, sx: 1, sy: 1,
        a0: 1, fade: 1, twinkle: 0, spin: 0, flip: 0, sway: 0, phase: 0,
      });
    }
  }

  spawn(o: SpawnOpts): Part {
    const n = this.parts.length;
    let p: Part | undefined;
    for (let k = 0; k < n; k++) {
      const c = this.parts[(this.cursor + k) % n];
      if (!c.alive) { p = c; this.cursor = (this.cursor + k + 1) % n; break; }
    }
    if (!p) { p = this.parts[this.cursor]; this.cursor = (this.cursor + 1) % n; } else this.live++;
    Object.assign(p, {
      alive: true, x: o.x, y: o.y, vx: o.vx ?? 0, vy: o.vy ?? 0, drag: o.drag ?? 0, g: o.g ?? 0, life: o.life, age: 0,
      s0: o.s0 ?? 1, s1: o.s1 ?? o.s0 ?? 1, sx: o.sx ?? 1, sy: o.sy ?? 1, a0: o.a0 ?? 1, fade: o.fade ?? 1,
      twinkle: o.twinkle ?? 0, spin: o.spin ?? 0, flip: o.flip ?? 0, sway: o.sway ?? 0, phase: Math.random() * 6.28,
    });
    p.img.setVisible(true).setActive(true).setPosition(p.x, p.y).setAngle(o.angle ?? 0).setTint(o.tint ?? 0xffffff);
    this.apply(p, 0);
    return p;
  }

  private apply(p: Part, t: number): void {
    const s = p.s0 + (p.s1 - p.s0) * t;
    let a = p.a0 * Math.pow(1 - t, p.fade);
    if (p.twinkle) a *= 1 - p.twinkle * Math.random();
    let sx = p.sx * s;
    if (p.flip) sx *= Math.cos(p.phase + p.age * p.flip);
    p.img.setScale(sx, p.sy * s).setAlpha(a);
  }

  /** Advance all live parts by dt seconds. */
  update(dt: number): void {
    if (!this.live) return;
    for (const p of this.parts) {
      if (!p.alive) continue;
      p.age += dt;
      if (p.age >= p.life) { p.alive = false; this.live--; p.img.setVisible(false).setActive(false); continue; }
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.vy += p.g * dt;
      p.x += (p.vx + (p.sway ? Math.sin(p.phase + p.age * 5) * p.sway : 0)) * dt;
      p.y += p.vy * dt;
      p.img.setPosition(p.x, p.y);
      if (p.spin) p.img.angle += p.spin * dt;
      this.apply(p, p.age / p.life);
    }
  }

  get count(): number { return this.live; }
}
