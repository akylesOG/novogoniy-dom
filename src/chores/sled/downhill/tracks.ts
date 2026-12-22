/**
 * Downhill modes («Трассы» / «Бесконечная»): track definitions, difficulty, path shape and the item generator.
 * Pure TS (no Phaser). World units: x across the 720-wide screen, y = distance down the hill. 1 m = 20 units.
 */
import { mulberry } from '../route';

export const M = 20;
export const W0 = 720;

export type Diff = 'easy' | 'normal' | 'hard';
export type Scenery = 'day' | 'dusk' | 'night' | 'village';
export type Pat = 'trees' | 'stumps' | 'slalom' | 'jump' | 'ice' | 'drift' | 'line' | 'pu';
export type Kind = 'tree' | 'stump' | 'ramp' | 'ice' | 'drift' | 'ginger' | 'star' | 'gate' | 'lamp' | 'roof' | 'pu' | 'finish' | 'check';
export const PU = ['magnet', 'scarf', 'turbo', 'slow'] as const;
export type PowerUp = typeof PU[number];

/** speed ×, obstacle density ×, steering response ×, gap / hit-box forgiveness × */
export const DIFF: Record<Diff, { speed: number; dens: number; steer: number; gap: number; hit: number }> = {
  easy: { speed: 0.84, dens: 0.65, steer: 1.35, gap: 1.25, hit: 0.78 },
  normal: { speed: 1, dens: 1, steer: 1, gap: 1, hit: 0.9 },
  hard: { speed: 1.18, dens: 1.35, steer: 0.85, gap: 0.86, hit: 1.05 },
};

export interface TrackDef {
  len: number; speed: number; hw0: number; hw1: number; amp: number; dens: number;
  pats: Partial<Record<Pat, number>>; scenery: [number, Scenery][]; lanterns?: boolean; seed: number;
}

const ALL: Partial<Record<Pat, number>> = { trees: 2, stumps: 1, slalom: 1, jump: 1.5, ice: 1, drift: 1, line: 1.5 };

/** 12 handcrafted tracks with a rising curve: wide & gentle → narrow, fast, dark and busy. */
export const TRACKS: TrackDef[] = [
  { len: 380, speed: 400, hw0: 300, hw1: 270, amp: 40, dens: 0.55, pats: { line: 3, trees: 2 }, scenery: [[0, 'day']], seed: 11 },
  { len: 420, speed: 420, hw0: 285, hw1: 240, amp: 60, dens: 0.75, pats: { stumps: 3, trees: 1, line: 2 }, scenery: [[0, 'day']], seed: 23 },
  { len: 450, speed: 430, hw0: 275, hw1: 235, amp: 60, dens: 0.75, pats: { jump: 3, line: 1, trees: 2 }, scenery: [[0, 'day']], seed: 37 },
  { len: 480, speed: 440, hw0: 265, hw1: 225, amp: 70, dens: 0.85, pats: { ice: 3, trees: 2, line: 1 }, scenery: [[0, 'day']], seed: 41 },
  { len: 500, speed: 450, hw0: 255, hw1: 205, amp: 80, dens: 0.95, pats: { drift: 3, stumps: 2, line: 1 }, scenery: [[0, 'dusk']], seed: 53 },
  { len: 520, speed: 460, hw0: 245, hw1: 200, amp: 90, dens: 1.05, pats: { trees: 2, stumps: 1, jump: 1, ice: 1, drift: 1, line: 1 }, scenery: [[0, 'dusk']], seed: 67 },
  { len: 550, speed: 455, hw0: 250, hw1: 215, amp: 60, dens: 0.9, pats: { slalom: 4, trees: 1, line: 1 }, scenery: [[0, 'day']], seed: 71 },
  { len: 560, speed: 465, hw0: 235, hw1: 195, amp: 90, dens: 1.05, pats: { trees: 2, stumps: 2, line: 2, jump: 1 }, scenery: [[0, 'night']], lanterns: true, seed: 83 },
  { len: 600, speed: 480, hw0: 205, hw1: 150, amp: 110, dens: 1.15, pats: { trees: 3, stumps: 2, line: 1, drift: 1 }, scenery: [[0, 'dusk']], seed: 97 },
  { len: 640, speed: 495, hw0: 215, hw1: 160, amp: 90, dens: 1.2, pats: { ice: 3, jump: 2, trees: 2, line: 1 }, scenery: [[0, 'dusk']], seed: 101 },
  { len: 680, speed: 500, hw0: 225, hw1: 180, amp: 80, dens: 1.25, pats: { slalom: 4, trees: 2, jump: 1 }, scenery: [[0, 'night']], lanterns: true, seed: 113 },
  {
    len: 900, speed: 515, hw0: 245, hw1: 150, amp: 110, dens: 1.35, pats: ALL,
    scenery: [[0, 'day'], [0.28, 'dusk'], [0.55, 'night'], [0.8, 'village']], lanterns: true, seed: 127,
  },
];

export const CHECK_M = 500;
export const SCENE_CYCLE: Scenery[] = ['day', 'dusk', 'night', 'village'];

export interface Item {
  k: Kind; x: number; y: number; r: number;
  /** display scale, variant (flag colour / power-up index / ice width) */
  s: number; v: number;
  /** gates: half width of the opening */
  gw: number;
  done: boolean; passed: boolean;
  img?: unknown; img2?: unknown; glow?: unknown;
}

export interface Spec {
  hw: number; amp: number; dens: number; pats: Partial<Record<Pat, number>>; lanterns: boolean; scenery: Scenery; speed: number;
}

export interface GenOpts { mode: 'track' | 'endless'; track?: TrackDef; diff: Diff; fast: boolean; seed: number }

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Path + items. Items come out sorted by y, generated a chunk at a time ahead of the camera. */
export class Course {
  readonly o: GenOpts;
  readonly r: () => number;
  /** finish line (track) in units; Infinity for endless */
  readonly finishY: number;
  readonly checkU: number;
  genY = 0;
  items: Item[] = [];
  totalPick = 0;
  totalGates = 0;
  private ph1: number;
  private ph2: number;
  private lastPu = 0;
  private flip = 1;

  constructor(o: GenOpts) {
    this.o = o;
    this.r = mulberry(o.seed);
    this.ph1 = this.r() * 6.28;
    this.ph2 = this.r() * 6.28;
    const lenM = o.track ? o.track.len * (o.fast ? 0.32 : 1) : Infinity;
    this.finishY = 700 + lenM * M;
    this.checkU = (o.fast ? 120 : CHECK_M) * M;
    this.genY = 700;
    // tracks are generated whole (fixed layout, so totals for snowflakes are known); endless streams in
    if (o.track) while (this.genY < this.finishY - 300) this.chunk();
  }

  /** distance in metres for a world y */
  metres(y: number): number { return Math.max(0, (y - 700) / M); }

  spec(y: number): Spec {
    const d = DIFF[this.o.diff];
    const t = this.o.track;
    if (t) {
      const f = Math.min(1, Math.max(0, (y - 700) / (this.finishY - 700)));
      let sc = t.scenery[0][1];
      for (const [k, s] of t.scenery) if (f >= k) sc = s;
      return {
        hw: (t.hw0 + (t.hw1 - t.hw0) * f) * (0.92 + 0.08 * d.gap), amp: t.amp, dens: t.dens * d.dens, pats: t.pats,
        lanterns: !!t.lanterns && (sc === 'night' || sc === 'village'), scenery: sc, speed: t.speed * d.speed,
      };
    }
    const m = this.metres(y);
    const pats: Partial<Record<Pat, number>> = { trees: 2.2, line: 1.6, stumps: 1 };
    if (m > 180) pats.jump = 1.2;
    if (m > 380) pats.ice = 1;
    if (m > 600) pats.drift = 1;
    if (m > 850) pats.slalom = 0.8;
    if (m > 1300) { pats.trees = 2.8; pats.stumps = 1.6; }
    const ci = Math.floor((y - 700) / this.checkU);
    const sc = SCENE_CYCLE[((ci % 4) + 4) % 4];
    const fastK = this.o.fast ? 3 : 1;
    return {
      hw: Math.max(150, 290 - m * 0.05 * fastK) * (0.9 + 0.1 * d.gap),
      amp: Math.min(120, 40 + m * 0.05 * fastK),
      dens: Math.min(2.3, 0.65 + (m * fastK) / 900) * d.dens,
      pats, lanterns: sc === 'night' || sc === 'village', scenery: sc,
      speed: Math.min(920, 400 + m * 0.17 * fastK) * d.speed,
    };
  }

  /** path centre + half width at y (continuous) */
  center(y: number): number {
    const sp = this.spec(y);
    const hw = this.halfW(y);
    const amp = Math.min(sp.amp, W0 / 2 + 40 - hw);
    const k = smooth((y - 300) / 900); // straight start
    return W0 / 2 + k * amp * (0.7 * Math.sin(y * 0.0011 + this.ph1) + 0.3 * Math.sin(y * 0.0029 + this.ph2));
  }

  halfW(y: number): number {
    const sp = this.spec(y);
    return sp.hw + 16 * Math.sin(y * 0.0017 + this.ph2);
  }

  /** generate items until genY passes `to` (endless) */
  ensure(to: number): void {
    while (this.genY < to && this.genY < this.finishY - 300) this.chunk();
  }

  private add(k: Kind, x: number, y: number, r: number, s = 1, v = 0, gw = 0): Item {
    const it: Item = { k, x, y, r, s, v, gw, done: false, passed: false };
    this.items.push(it);
    if (k === 'ginger' || k === 'star') this.totalPick++;
    if (k === 'gate') this.totalGates++;
    return it;
  }

  private pick(p: Partial<Record<Pat, number>>): Pat {
    let sum = 0;
    for (const k in p) sum += p[k as Pat] ?? 0;
    let x = this.r() * sum;
    for (const k in p) { x -= p[k as Pat] ?? 0; if (x <= 0) return k as Pat; }
    return 'trees';
  }

  /** a row of obstacles leaving a guaranteed gap */
  private row(y: number, n: number, kinds: Kind[]): number {
    const c = this.center(y), hw = this.halfW(y), d = DIFF[this.o.diff];
    const lo = c - hw + 40, hi = c + hw - 40;
    const gap = 190 * d.gap;
    const gx = lo + gap / 2 + this.r() * Math.max(0, hi - lo - gap);
    const placed: number[] = [];
    for (let i = 0; i < n; i++) {
      for (let a = 0; a < 8; a++) {
        const x = lo + this.r() * (hi - lo);
        if (Math.abs(x - gx) < gap / 2 + 34) continue;
        if (placed.some((p) => Math.abs(p - x) < 80)) continue;
        placed.push(x);
        const k = kinds[Math.floor(this.r() * kinds.length)];
        this.add(k, x, y + (this.r() - 0.5) * 40, k === 'tree' ? 30 : 22, k === 'tree' ? 0.8 + this.r() * 0.35 : 0.9 + this.r() * 0.25);
        break;
      }
    }
    return gx;
  }

  private line(y0: number, y1: number, kind: 'ginger' | 'star', xAt?: (y: number) => number): void {
    const ph = this.r() * 6;
    for (let y = y0; y < y1; y += 70) {
      const c = this.center(y), hw = this.halfW(y);
      const x = xAt ? xAt(y) : c + Math.sin(y * 0.006 + ph) * hw * 0.5;
      this.add(kind, x, y, 40);
    }
  }

  private chunk(): void {
    const CH = 520;
    const y0 = this.genY;
    const start = this.items.length;
    this.genY += CH;
    const sp = this.spec(y0);
    const endless = this.o.mode === 'endless';
    const pick = endless ? 'ginger' : 'star';
    const pats = { ...sp.pats };
    if (endless && this.metres(y0) > 120 && y0 - this.lastPu > 2600) pats.pu = 1.4;
    const p = this.pick(pats);
    const nRows = Math.max(1, Math.round(sp.dens * 1.8));
    const nPer = (k: number) => Math.max(1, Math.min(4, Math.round(sp.dens * k + this.r() * 0.8)));
    switch (p) {
      case 'trees':
      case 'stumps': {
        const kinds: Kind[] = p === 'trees' ? ['tree', 'tree', 'stump'] : ['stump', 'stump', 'tree'];
        let last = 0;
        for (let i = 0; i < nRows; i++) last = this.row(y0 + 60 + (i * (CH - 80)) / nRows, nPer(1.4), kinds);
        if (this.r() < 0.6) this.add(pick, last, y0 + CH - 40, 40);
        break;
      }
      case 'line': {
        this.line(y0 + 40, y0 + CH - 40, pick);
        if (sp.dens > 0.9) this.row(y0 + CH / 2, 1, ['tree', 'stump']);
        break;
      }
      case 'slalom': {
        const gw = 92 * DIFF[this.o.diff].gap;
        for (const f of [0.25, 0.75]) {
          const y = y0 + CH * f;
          const c = this.center(y), hw = this.halfW(y);
          this.flip = -this.flip;
          const x = c + this.flip * Math.max(0, hw - gw - 40) * 0.8;
          this.add('gate', x, y, 0, 1, this.flip > 0 ? 0 : 1, gw);
          // a tree on the far side, so the line really snakes
          if (sp.dens > 0.85) this.add('tree', c - this.flip * (hw * 0.55), y + (this.r() - 0.5) * 60, 30, 0.85);
        }
        break;
      }
      case 'jump': {
        const y = y0 + 110;
        const c = this.center(y), hw = this.halfW(y);
        const x = c + (this.r() - 0.5) * hw * 0.6;
        this.add('ramp', x, y, 0);
        // a pickup arc in the air beyond the lip
        for (let i = 0; i < 4; i++) this.add(pick, x, y + 170 + i * 70, 40, 1, 1);
        // trees beside the landing (air carries you over nothing — the ramp is the safe line)
        if (sp.dens > 0.7) { this.add('stump', x - 150, y + 120, 22, 0.9); this.add('stump', x + 150, y + 140, 22, 0.9); }
        break;
      }
      case 'ice': {
        const y = y0 + 220;
        const c = this.center(y), hw = this.halfW(y);
        this.add('ice', c, y, 0, (hw * 2) / 220, 0);
        if (sp.dens > 0.8) this.row(y0 + CH - 70, nPer(1), ['stump']);
        this.line(y0 + 160, y0 + 300, pick, () => c);
        break;
      }
      case 'drift': {
        const y = y0 + 200;
        const c = this.center(y), hw = this.halfW(y);
        const side = this.r() < 0.5 ? -1 : 1;
        this.add('drift', c + side * hw * 0.4, y, 0, 1.1 + this.r() * 0.3);
        if (sp.dens > 1) this.add('drift', c - side * hw * 0.55, y + 200, 0, 0.9);
        this.line(y0 + 120, y0 + 320, pick, () => c - side * hw * 0.35);
        break;
      }
      case 'pu': {
        this.lastPu = y0;
        const y = y0 + 260, c = this.center(y);
        this.add('pu', c + (this.r() - 0.5) * 160, y, 46, 1, Math.floor(this.r() * PU.length));
        this.row(y0 + 80, nPer(1), ['tree', 'stump']);
        break;
      }
    }
    // decor: lanterns at the edges at night, izba roofs in the village
    if (sp.lanterns) {
      for (const f of [0.15, 0.65]) {
        const y = y0 + CH * f;
        this.flip = -this.flip;
        this.add('lamp', this.center(y) + this.flip * (this.halfW(y) + 26), y, 0);
      }
    }
    if (sp.scenery === 'village') {
      const y = y0 + CH * (0.3 + this.r() * 0.4);
      const sd = this.r() < 0.5 ? -1 : 1;
      this.add('roof', this.center(y) + sd * (this.halfW(y) + 150), y, 0, 0.9 + this.r() * 0.2, sd > 0 ? 1 : 0);
    }
    // endless: checkpoint banners every 500 m
    if (endless) {
      const ci = Math.floor((this.genY - 700) / this.checkU);
      const cy = 700 + ci * this.checkU;
      if (ci > 0 && cy >= y0 && cy < this.genY) this.add('check', this.center(cy), cy, 0, 1, ci);
    }
    if (!endless && this.genY >= this.finishY - 300) this.add('finish', this.center(this.finishY), this.finishY, 0);
    // a chunk's items all lie inside [y0, y0 + CH): sort only the fresh ones (shown items keep their indices)
    const fresh = this.items.splice(start).sort((a, b) => a.y - b.y);
    for (const it of fresh) this.items.push(it);
  }
}
