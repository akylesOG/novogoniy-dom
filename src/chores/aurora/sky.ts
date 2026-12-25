import Phaser from 'phaser';
import { quality } from '../../core/quality';
import { H, W } from '../../core/style';
import { clamp, mix, noise1 } from '../../forest/paint';
import type { Mountain, Ribbon } from '../../mountain';
import { Curtain, N } from './curtain';
import { COLS as MOODS, cut, DYES, type Brush } from './data';
import { buzz, DEGREES, sound, STEP, STEPS } from './sound';

/**
 * THE LIVING SKY — curtains drawn with a finger and everything a finger can do with them:
 *   draw in the dark = a new curtain · take its bright hem = pull it, let go = it swings · draw across others = strum them ·
 *   hold still = light gathers under the finger, let go = it bursts · shake a held curtain = it crumbles into stars · tap = a drop of light.
 * The solar wind (a pale gleam) crosses the sky once per bar and plays each fold it meets.
 */
export const TOP = Math.round(H * 0.12), LOW = Math.round(H * 0.62);
export const degAt = (y: number): number => Math.max(0, Math.min(DEGREES - 1, Math.round(((LOW - y) / (LOW - TOP)) * (DEGREES - 1))));
export const yOf = (deg: number): number => LOW - (deg / (DEGREES - 1)) * (LOW - TOP);
const BX = 12, BY = 14, CW = W / BX, CH = H / BY;
const POOL = 8, ADD = Phaser.BlendModes.ADD, RAYS = 'mountain.sky.rays', VEIL = 'mountain.sky.veil';
interface Strip { rope: Phaser.GameObjects.Rope; rep: number; run: number; k: number; veil: boolean }
export interface SkyEvents { drawn(c: Curtain): void; moved(c: Curtain): void; crossed?(a: Curtain, b: Curtain, x: number, y: number): void; tap?(x: number, y: number): boolean; step?(s: number): void; touched?(c: Curtain): void; first?(): void }
export interface Drop { im: Phaser.GameObjects.Image; vx: number; vy: number; t: number; life: number; s: number }

export class Sky {
  readonly curtains: Curtain[] = Array.from({ length: POOL }, () => new Curtain()); brush: Brush = 'emerald'; max = 5; enabled = false; wind = 0; storm = 0; tempo = 1; /** 0…1 overall brightness (dawn, finale) */ level = 1; fades = true;
  /** what shades the light at a point: clouds, the moon. 1 = clear */ shadeAt: (x: number, y: number) => number = () => 1;
  /** a cloud under the finger: true = it took the stroke */ catchCloud: (x: number, y: number, vx: number, vy: number, start: boolean) => boolean = () => false;
  /** near the beginning of a dream a finger wants to draw, not to pull */ mayGrab: (x: number, y: number) => boolean = () => true;
  mode: '' | 'draw' | 'grab' | 'cloud' | 'wait' | 'gather' = ''; fx = 0; fy = 0; playX = 0; step = 0; drawnCount = 0; total = 0; notes = 0;
  private strips: Strip[][] = []; private carriers: Ribbon[] = []; private cur: Curtain | null = null; private nz = noise1(77); private ids = 1; private t = 0; private seq = 0; private lastDeg = -1; private lastNote = 0; private speed = 0; private downAt = 0; private x0 = 0; private y0 = 0; private pid = -1; private flips = 0; private flipDir = 0; private flipAt = 0; private pair = 0; private drops: Drop[] = []; private halo!: Phaser.GameObjects.Image; private core!: Phaser.GameObjects.Image; private gleam!: Phaser.GameObjects.Image; private charge = 0; private level2 = false; private pulses = Array.from({ length: 5 }, () => ({ x: 0, y: 0, t: 9, p: 0, b: 'emerald' as Brush })); private di = 0; private pi = 0;
  /** how much light already hangs in each part of the sky: like an eye, the picture closes its iris before it burns white */ private dens = new Float32Array(BX * BY); private iris = new Float32Array(BX * BY).fill(1);
  private hh = new Float32Array(N); private ha = new Float32Array(N); private hl = new Float32Array(N); private ln = new Float32Array(N);

  constructor(s: Phaser.Scene, M: Mountain, private ev: SkyEvents) {
    M.sky!.calm = 0;
    for (let i = 0; i < POOL; i++) this.strips.push(([[1, 0, 0.36, true], [1, 0.012, 1.05, false], [2.1, -0.01, 0.55, false]] as [number, number, number, boolean][]).map(([rep, run, k, veil]) => { const rope = s.add.rope(0, 0, veil ? VEIL : RAYS, undefined, Array.from({ length: N }, () => ({ x: 0, y: 0 }))).setBlendMode(ADD).setDepth(-473 + (veil ? 0 : 0.1)).setScrollFactor(0).setVisible(false); rope.updateVertices(); (rope as unknown as { preUpdate(): void }).preUpdate = () => undefined; return { rope, rep, run, k, veil }; }));
    // unseen ribbons of the kit carry our colours to snow, ice and rock
    for (let i = 0; i < 3; i++) { const r = M.sky!.ribbon([{ x: 0, y: 300 }, { x: W / 3, y: 320 }, { x: W * 0.66, y: 300 }, { x: W, y: 320 }], { alpha: 0, h: 200, sway: 0 }); for (const q of (r as unknown as { ss: Strip[] }).ss) q.rope.setVisible(false); this.carriers.push(r); }
    this.halo = s.add.image(0, 0, 'glow').setBlendMode(ADD).setDepth(-455).setAlpha(0); this.core = s.add.image(0, 0, 'spark').setBlendMode(ADD).setDepth(-454).setAlpha(0); this.gleam = s.add.image(0, TOP - 60, RAYS).setOrigin(0.5, 0).setDisplaySize(150, LOW - TOP + 160).setBlendMode(ADD).setDepth(-472).setAlpha(0).setTint(0xbfe8ff);
    for (let i = 0; i < 90; i++) this.drops.push({ im: s.add.image(0, 0, i % 3 ? 'dot' : 'spark').setBlendMode(ADD).setDepth(-453).setVisible(false), vx: 0, vy: 0, t: 9, life: 1, s: 0.2 });
    quality.bind(s, (l) => { this.level2 = l === 2; });
    const I = s.input; I.on('pointerdown', this.down, this); I.on('pointermove', this.move, this); I.on('pointerup', this.up, this); I.on('pointerupoutside', this.up, this); s.game.events.on('blur', this.lost, this);
    s.events.once('shutdown', () => { I.off('pointerdown', this.down, this); I.off('pointermove', this.move, this); I.off('pointerup', this.up, this); I.off('pointerupoutside', this.up, this); s.game.events.off('blur', this.lost, this); });
  }
  get alive(): Curtain[] { return this.curtains.filter((c) => c.live && !c.dying); }
  // ───────────── the finger ─────────────
  private down(p: Phaser.Input.Pointer, over: unknown[]): void {
    if (!this.enabled || this.mode || over.length) return; const { x, y } = p; if (y > LOW + (H - LOW) * 0.32) { this.ev.tap?.(x, y); return; }
    this.pid = p.id; this.fx = this.x0 = x; this.fy = this.y0 = y; this.speed = 0; this.downAt = this.t; this.charge = 0; this.flips = 0; this.flipDir = 0;
    if (this.catchCloud(x, y, 0, 0, true)) { this.mode = 'cloud'; return; }
    let best: Curtain | null = null, bi = 0, bd = this.mayGrab(x, y) ? 28 : -1; for (const c of this.curtains) if (c.live && !c.dying && !c.drawing) { const q = c.near(x, y); if (q.d < bd) { bd = q.d; bi = q.i; best = c; } }
    if (best) { this.mode = 'grab'; this.cur = best; best.grabbed = bi; best.flare[bi] = 1; best.power = 1; sound.note(best.brush, degAt(y), 0.7, x / W * 2 - 1, true); buzz(8); this.ev.touched?.(best); return; }
    this.mode = 'wait';
  }
  private move(p: Phaser.Input.Pointer): void {
    if (!this.mode || p.id !== this.pid) return; if (!p.isDown) { this.up(p); return; }
    const x = clamp(p.x, 4, W - 4), y = clamp(p.y, TOP * 0.55, H * 0.8), mx = x - this.fx, my = y - this.fy, d = Math.hypot(mx, my); if (d < 0.5) return; this.speed = Math.max(this.speed, d * 0.06); this.fx = x; this.fy = y;
    if (this.mode === 'cloud') { this.catchCloud(x, y, mx, my, false); return; }
    if (this.mode === 'grab' && this.cur) { const c = this.cur; c.drag(mx, my, 1 / 60); const dir = Math.sign(mx); if (Math.abs(mx) > 5 && dir !== this.flipDir) { if (this.t - this.flipAt > 0.7) this.flips = 0; this.flipDir = dir; this.flipAt = this.t; if (++this.flips >= 6) { this.shed(c); this.mode = ''; this.cur = null; return; } } this.liveNote(c, y, x); return; }
    if (this.mode === 'gather') return; // the light follows by itself
    if (this.mode === 'wait') { if (Math.hypot(x - this.x0, y - this.y0) < 12) return; const c = this.fresh(this.x0, this.y0); this.cur = c; this.mode = 'draw'; }
    const c = this.cur; if (this.mode !== 'draw' || !c) return; if (c.add(x, y)) c.lay(); this.catchCloud(x, y, mx * 0.6, my * 0.6, false); this.liveNote(c, y, x); this.strum(x, y, mx, my, c);
  }
  private lost(): void { if (this.mode) this.finish(); }
  private up(p: Phaser.Input.Pointer): void { if (!this.mode || p.id !== this.pid) return; this.finish(); }
  private finish(): void {
    const m = this.mode, c = this.cur; this.mode = ''; this.cur = null; this.pid = -1; sound.hush(); this.lastDeg = -1;
    if (m === 'wait') { if (this.ev.tap?.(this.x0, this.y0)) return; this.drop(this.x0, this.y0); }
    else if (m === 'gather') this.release();
    else if (m === 'grab' && c) { c.drop2(); this.pulse(this.fx, this.fy, 0.7, c.brush); this.ev.moved(c); }
    else if (m === 'draw' && c) { c.release(); if (c.length < 70) { c.dying = 0.6; this.drop(this.fx, this.fy); return; } this.drawnCount++; this.total += c.length; this.pulse(this.fx, this.fy, 0.8, c.brush); this.ev.drawn(c); }
  }
  /** a finger still down when the scene changes keeps working: it simply starts anew */
  cancel(): void { if (this.mode) this.finish(); }

  // ───────────── what light does ─────────────
  fresh(x: number, y: number, brush: Brush = this.brush): Curtain {
    const on = this.alive; if (on.length >= this.max) { on.sort((a, b) => (a.keep ? 1e6 : 0) + a.id - ((b.keep ? 1e6 : 0) + b.id)); on[0].dying = 1.4; }
    let c = this.curtains.find((q) => !q.live); if (!c) { c = this.curtains.reduce((a, b) => (a.gain * (a.dying ? 0 : 1) + a.id * 1e-6 <= b.gain * (b.dying ? 0 : 1) + b.id * 1e-6 ? a : b)); c.live = false; }
    c.begin(x, y, brush, H * (brush === 'rose' ? 0.3 : brush === 'violet' ? 0.2 : 0.245), this.ids++); this.lastDeg = -1; this.ev.first?.(); return c;
  }
  hang(p: number[], brush: Brush, hk = 1): Curtain { const c = this.fresh(p[0], p[1], brush); c.hang(p, brush, H * 0.245 * hk, c.id); return c; }
  private liveNote(c: Curtain, y: number, x: number): void { const d = degAt(y), pan = (x / W) * 2 - 1; sound.sing(d, this.speed, c.brush); if (d !== this.lastDeg && this.t - this.lastNote > 0.075) { this.lastDeg = d; this.lastNote = this.t; this.notes++; sound.note(c.brush, d, 0.42 + Math.min(0.5, this.speed * 0.5), pan, true); buzz(5); const i = c.drawing ? N - 3 : c.grabbed; if (i >= 0) this.flareAt(c, i, 0.8); this.spill(x, y, c.brush, 2, 60); } }
  private strum(x: number, y: number, mx: number, my: number, but: Curtain | null): void { for (const c of this.curtains) if (c.live && c !== but && !c.dying) { const i = c.brushBy(x, y, mx * 5, my * 5, 60); if (i >= 0 && c.mute <= 0 && c.near(x, y).d < 26) { c.mute = 170; c.power = Math.min(1, c.power + 0.2); this.flareAt(c, i, 1); sound.note(c.brush, degAt(c.y[i]), 0.7, (x / W) * 2 - 1, true, 0.4); this.spill(x, y, c.brush, 4, 90); this.ev.touched?.(c); } } }
  flareAt(c: Curtain, i: number, p: number): void { for (let k = -4; k <= 4; k++) { const j = i + k; if (j >= 0 && j < N) c.flare[j] = Math.max(c.flare[j], p * (1 - Math.abs(k) / 5)); } }
  pulse(x: number, y: number, p: number, b: Brush = this.brush): void { const q = this.pulses[this.pi++ % 5]; q.x = x; q.y = y; q.t = 0; q.p = p; q.b = b; }
  /** a drop of light falls into the sky: rings run through the curtains and strum them */
  drop(x: number, y: number): void { this.pulse(x, y, 1); sound.note(this.brush, degAt(y), 0.8, (x / W) * 2 - 1, true, 0.6); this.spill(x, y, this.brush, 8, 130); buzz(6); }
  private release(): void { const p = Math.min(1, this.charge); sound.burst(0.4 + p * 0.6); buzz([12, 20, 25]); this.pulse(this.fx, this.fy, 1.2 + p); this.spill(this.fx, this.fy, this.brush, 14 + Math.round(p * 16), 330); for (const c of this.curtains) if (c.live) for (let i = 0; i < N; i++) { const dx = c.x[i] - this.fx, dy = c.y[i] - this.fy, d = Math.hypot(dx, dy) + 30, w = (Math.exp(-d / 260) * 760 * (0.4 + p)) / d; c.vx[i] += dx * w; c.vy[i] += dy * w; c.power = 1; } this.charge = 0; }
  /** shaken loose: it crumbles into stars */
  shed(c: Curtain): void { c.grabbed = -1; c.dying = 0.9; sound.hush(); sound.glitter(1); buzz([8, 30, 8, 30, 8]); for (let i = 0; i < N; i += this.level2 ? 5 : 2) this.spill(c.x[i], c.y[i] - 20, c.brush, 1, 150); }
  colour(b: Brush, i = 1, s = 0.5): number { const m = b === 'prism' ? DYES[Math.floor(clamp(s) * 4.99)] : b; return MOODS[m][i]; }
  spill(x: number, y: number, b: Brush, n: number, v: number): void { if (this.level2) n = Math.ceil(n / 2); for (let k = 0; k < n; k++) { const d = this.drops[this.di++ % this.drops.length], a = Math.random() * 6.28, q = v * (0.3 + Math.random() * 0.7); d.vx = Math.cos(a) * q; d.vy = Math.sin(a) * q; d.t = 0; d.life = 0.6 + Math.random() * 0.9; d.s = 0.12 + Math.random() * 0.28; d.im.setPosition(x, y).setTint(this.colour(b, 0, Math.random())).setVisible(true); } }

  update(dt: number, M: Mountain): void {
    this.t += dt; const W2 = this.wind + M.wind * 0.5, K = this.level2 ? 2 : 3;
    // hold still: light gathers
    if (this.mode === 'wait' && this.t - this.downAt > 0.34) { this.mode = 'gather'; this.charge = 0; buzz(10); }
    if (this.mode === 'gather') { this.charge = Math.min(1.2, this.charge + dt * 0.7); for (const c of this.curtains) if (c.live) for (let i = 0; i < N; i++) { const dx = this.fx - c.x[i], dy = this.fy - c.y[i], d = Math.hypot(dx, dy) + 20, w = Math.exp(-d / 210) * 15 * dt * this.charge; c.vx[i] += dx * w; c.vy[i] += dy * w; } if (Math.random() < 0.3) { const a = Math.random() * 6.28, r = 90 + Math.random() * 90, d = this.drops[this.di++ % this.drops.length]; d.t = 0; d.life = 0.6; d.s = 0.3; d.vx = -Math.cos(a) * r * 1.7; d.vy = -Math.sin(a) * r * 1.7; d.im.setPosition(this.fx + Math.cos(a) * r, this.fy + Math.sin(a) * r).setTint(this.colour(this.brush, 0, Math.random())).setVisible(true); } sound.sing(degAt(this.fy) + Math.round(this.charge * 3), this.charge, this.brush); }
    this.speed *= Math.exp(-dt * 5); if (this.mode === 'draw' && this.cur) sound.sing(degAt(this.fy), this.speed, this.brush);
    const on = this.mode === 'draw' || this.mode === 'grab' || this.mode === 'gather', ha = on ? 0.55 + (this.mode === 'gather' ? this.charge * 0.4 : Math.min(0.35, this.speed * 0.4)) : 0, br = this.cur?.brush ?? this.brush, hs = 1.3 + (this.mode === 'gather' ? this.charge * 1.7 : this.speed * 0.8); this.halo.setPosition(this.fx, this.fy).setAlpha(this.halo.alpha + (ha - this.halo.alpha) * Math.min(1, dt * 12)).setScale(hs).setTint(this.colour(br, 1, (this.t * 0.3) % 1)); this.core.setPosition(this.fx, this.fy).setAlpha(this.halo.alpha * 1.4).setScale(1.2 + hs * 0.6).setAngle(this.t * 40);
    // springs, light, shade
    let shine = 0; for (const c of this.curtains) { if (!c.live) continue; c.step(Math.min(dt, 0.034), this.t, W2 + (this.storm ? Math.sin(this.t * 1.7) * 1.4 : 0), TOP); if (this.fades && !c.drawing && !c.steve) c.power = Math.max(0, c.power - dt * (c.power > 0.5 ? 0.0085 : 0.014)); if (c.dying > 0) { c.gain -= dt / c.dying; if (c.gain <= 0) c.live = false; } else if (c.power <= 0.02) c.dying = 1; if (c.live) for (let i = 0; i < N; i += 1) if ((i + this.di) % 4 === 0 || dt > 0.05) c.shade[i] += (this.shadeAt(c.x[i], c.y[i]) - c.shade[i]) * 0.3; shine += c.live ? c.power * c.gain : 0; }
    for (const q of this.pulses) if (q.t < 3) q.t += dt;
    for (const d of this.drops) { if (d.t >= d.life) { if (d.im.visible) d.im.setVisible(false); continue; } d.t += dt; const q = d.t / d.life; d.vx *= 1 - dt * 1.6; d.vy = d.vy * (1 - dt * 1.6) + 46 * dt; d.im.x += (d.vx + W2 * 60) * dt; d.im.y += d.vy * dt; d.im.setScale(d.s * (1 - q * 0.7)).setAlpha((1 - q) * 0.95); }
    this.cross(); this.play(dt, shine);
    for (let i = 0; i < this.dens.length; i++) { const w = 1 / (1 + Math.max(0, this.dens[i] - 0.75) * 1.15); this.iris[i] += (w - this.iris[i]) * 0.2; this.dens[i] = 0; }
    this.curtains.forEach((c, i) => { const ss = this.strips[i]; for (let j = 0; j < 3; j++) ss[j].rope.setVisible(c.live && j < K); if (c.live) this.drape(c, ss, K); });
    // colours for the snow below
    this.carry(M);
  }
  private carry(M: Mountain): void { const sk = M.sky!; sk.energy = 1; let n = 0; for (const c of this.curtains) if (c.live && n < 3 && c.power * c.gain > 0.1) { const r = this.carriers[n++], q = Math.floor(this.t * 8) % 2 === 0; if (q) { for (let k = 0; k < 4; k++) { const j = Math.round((k / 3) * (N - 1)); r.points[k].x = clamp(c.x[j], 0, W); r.points[k].y = c.y[j]; } r.touch(); } r.colors = MOODS[c.brush === 'prism' ? DYES[Math.floor(this.t * 0.7) % 5] : c.brush]; r.alpha += (1.35 * c.power * c.gain * this.level - r.alpha) * 0.08; } for (; n < 3; n++) this.carriers[n].alpha *= 0.94; }
  /** where two curtains meet they shimmer and mix */
  private cross(): void {
    const n = this.curtains.length, total = (n * (n - 1)) / 2; for (let q = 0; q < 3; q++) { const k = this.pair++ % total; let a = 0, r = k; while (r >= n - 1 - a) { r -= n - 1 - a; a++; } const A = this.curtains[a], B = this.curtains[a + 1 + r]; if (!A.live || !B.live || A.dying || B.dying) continue;
      for (let i = 0; i < N - 2; i += 2) for (let j = 0; j < N - 2; j += 2) { const u = cut(A.x[i], A.y[i], A.x[i + 2], A.y[i + 2], B.x[j], B.y[j], B.x[j + 2], B.y[j + 2]); if (u < 0) continue; for (let m = -5; m <= 5; m++) { const g = 1 - Math.abs(m) / 6; for (const [C, D, z] of [[A, B, i], [B, A, j]] as const) { const w = z + 1 + m; if (w >= 0 && w < N) { C.shim[w] = Math.max(C.shim[w], g); C.mixWith[w] = D; } } } const x = A.x[i] + (A.x[i + 2] - A.x[i]) * u, y = A.y[i] + (A.y[i + 2] - A.y[i]) * u; if (Math.random() < 0.25) this.spill(x, y, Math.random() < 0.5 ? A.brush : B.brush, 1, 50); if (!A.drawing && !B.drawing) this.ev.crossed?.(A, B, x, y); } }
  }
  /** the solar wind crosses the sky and plays every fold */
  private play(dt: number, shine: number): void {
    this.seq += (dt * this.tempo) / STEP; const vis = clamp(shine * 0.35); this.playX = (((this.step - 1 + this.seq + STEPS) % STEPS) / STEPS) * (W + 40) - 20; this.gleam.x = this.playX; this.gleam.setAlpha(vis * 0.13 * this.level);
    while (this.seq >= 1) { this.seq -= 1; const s = this.step; this.step = (s + 1) % STEPS; sound.tick(s); if (s === 0) sound.chord(clamp(0.25 + shine * 0.3) * this.level); const x = ((s + 0.5) / STEPS) * W; let voices = 0;
      for (const c of this.curtains) { if (!c.live || c.dying || c.drawing || c.gain < 0.3) continue; let hits = 0; for (let i = 0; i < N - 1 && hits < 2 && voices < 5; i++) { const a = c.x[i], b = c.x[i + 1]; if ((a - x) * (b - x) > 0 || a === b) continue; const deg = degAt(c.y[i]), gap = this.stepNo - c.lastStep; hits++; const v = c.power * c.shade[i]; if (v < 0.12) continue; if (hits === 1 && deg === c.lastDeg && gap < 4) continue; if (hits === 1) { c.lastDeg = deg; c.lastStep = this.stepNo; } voices++; sound.note(c.brush, deg, (s % 4 === 0 ? 0.62 : 0.44) * v * this.level, (x / W) * 1.6 - 0.8, false, c.brush === 'rose' ? 0.6 : 0); this.flareAt(c, i, 0.95); this.spill(c.x[i], c.y[i], c.brush, 1, 40); } }
      this.stepNo++; this.ev.step?.(s); }
  }
  stepNo = 0;

  private irisAt(x: number, y: number): number { const a = clamp(x / CW - 0.5, 0, BX - 1.001), b = clamp(y / CH - 0.5, 0, BY - 1.001), i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, Q = this.iris, k = j * BX + i; return (Q[k] * (1 - u) + Q[k + 1] * u) * (1 - v) + (Q[k + BX] * (1 - u) + Q[k + BX + 1] * u) * v; }
  private drape(c: Curtain, ss: Strip[], K: number): void {
    const { hh, ha, hl, ln, nz } = this, { x, y } = c, T = this.t, pr = c.brush === 'prism', base = MOODS[c.brush === 'prism' ? 'emerald' : c.brush], quick = c.brush === 'violet' ? 2.4 : 1, amp = c.gain * this.level * 1.22 * (0.22 + 0.78 * Math.min(1, c.power * 1.25)); let len = 0;
    for (let i = 0; i < N; i++) {
      const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1; if (i) len += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]); ln[i] = len; const s = i / (N - 1), flat = Math.abs(dx) / l, open = clamp((c.age - c.born[i]) * 1.9), un = open * open * (3 - 2 * open); let w = 0; for (const q of this.pulses) if (q.t < 3) { const d = Math.hypot(x[i] - q.x, (y[i] - q.y) * 0.6) - q.t * 560; if (Math.abs(d) < 240) w += q.p * Math.exp(-(d * d) / 9000) * Math.exp(-q.t * 1.1); } w = Math.min(w, 1.1);
      const f = c.flare[i]; hl[i] = (dy / l) * (1 - flat) * 0.3; hh[i] = c.h * (0.84 + 0.3 * nz(s * 5 + T * 0.13 * quick + c.id * 3)) * (0.06 + 0.94 * un) * (1 + w * 0.25 + f * 0.3 + (1 - un) * open * 0.5) * (this.storm ? 1.15 + 0.2 * Math.sin(i * 0.4 + T * 9) : 1);
      ha[i] = (0.76 + 0.46 * nz(s * 4 - T * 0.3 * quick + c.id * 7)) * (c.drawing ? clamp(i / 5) : clamp(Math.sin(Math.PI * clamp(s * 0.97 + 0.015)) * 2.6)) * clamp(0.55 / (flat + 0.2), 0.62, 1.35) * clamp(0.22 + flat * 2.4) * (1 + w * 1.4 + f * 1.1 + c.shim[i] * 0.35 + (1 - un) * 0.9) * c.shade[i] * amp;
      const bx = clamp(Math.floor(x[i] / CW), 0, BX - 1), share = (Math.max(Math.abs(dx), Math.abs(dy) * 0.55) * 0.5) / CW; for (let q = 0; q < 3; q++) { const by = clamp(Math.floor((y[i] - q * hh[i] * 0.33) / CH), 0, BY - 1); this.dens[by * BX + bx] += share * ha[i] * (1 - q * 0.25); }
      ha[i] *= this.irisAt(x[i], y[i] - hh[i] * 0.2);
    }
    for (let k = 0; k < K; k++) {
      const q = ss[k], R = q.rope, v = R.vertices as unknown as Float32Array, uv = R.uv as unknown as Float32Array, co = R.colors as unknown as Uint32Array, al = R.alphas as unknown as Float32Array, sh = (T * q.run * quick + c.id * 0.37) % 1; R.dirty = false;
      for (let i = 0; i < N; i++) {
        let hem: number = base[0], body: number = base[1], top: number = base[2]; if (pr) { const z = ((i / N) * 4 + T * 0.25) % 5, z0 = Math.floor(z), A = MOODS[DYES[z0]], B = MOODS[DYES[(z0 + 1) % 5]], e = z - z0; hem = mix(A[0], B[0], e); body = mix(A[1], B[1], e); top = mix(A[2], B[2], e); }
        const m = c.mixWith[i]; if (m && c.shim[i] > 0.05) { const B = MOODS[m.brush === 'prism' ? 'gold' : m.brush], e = c.shim[i] * 0.5, g = (c.brush === 'emerald' && m.brush === 'rose') || (c.brush === 'rose' && m.brush === 'emerald'); body = mix(body, g ? MOODS.gold[1] : B[1], g ? c.shim[i] : e); hem = mix(hem, g ? MOODS.gold[0] : B[0], e); }
        if (c.steve) { hem = i % 4 < 2 ? 0x9dffb0 : 0xe8b8ff; body = 0xb070f0; top = 0xe0a0e8; }
        hem = mix(body, hem, 0.55 + 0.45 * c.flare[i]); if (c.flare[i] > 0.1) hem = mix(hem, 0xffffff, c.flare[i] * 0.5);
        const h = hh[i] * (q.veil ? 1.25 : 1), dn = q.veil ? hh[i] * 0.3 : 0, j = i * 4, u = (ln[i] / 760) * q.rep + sh; v[j] = x[i] + hl[i] * h - (x[i] - W / 2) * 0.05; v[j + 1] = y[i] - h; v[j + 2] = x[i]; v[j + 3] = y[i] + dn; uv[j] = uv[j + 2] = u; uv[j + 1] = 0.998; uv[j + 3] = 0.002; const a = clamp(ha[i] * q.k); al[i * 2] = al[i * 2 + 1] = a; co[i * 2] = q.veil ? body : top; co[i * 2 + 1] = q.veil ? body : hem;
      }
    }
  }
}
