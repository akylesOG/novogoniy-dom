import Phaser from 'phaser';
import { lacquerButton } from '../../fair';
import { W } from '../../core/style';
import { BENCH, GY, T } from './art';
import { brushes, enamels, lacquers, wheels } from './data';
import { emptyBody, GU, GV, PU, PV, type Body, type Lathe } from './lathe';
import { ENAMEL, GLIT, LACQ, paintOp, RHO, type Brush, type Op } from './orn';
import { NOTE } from './sfx';
import { clamp } from './sim';
import { ADD, ghost, near, Stage, type Host } from './stage';

export const CX = W / 2;
/** the cold ornament hangs from its neck; where and how big */
export const fit = (b: Body, w = 350, h = 390): number => { let R = 0, o = 0; for (let i = 0; i < b.q.length; i++) { R = Math.max(R, b.q[i]); o = Math.max(o, Math.hypot(b.ox[i], b.oy[i])); } return Math.min(h / b.L, w / (2 * (Math.sqrt(R) + o * 0.7)), 1.9); };
/** cools the living body into a still one */
export function freeze(l: Lathe): void { const a = l.body, b = emptyBody(a.q.length); b.L = a.L; b.ribs = { ...a.ribs }; for (let i = 0; i < a.q.length; i++) { b.q[i] = a.q[i]; b.ox[i] = a.ox[i]; b.oy[i] = a.oy[i]; b.rib[i] = a.rib[i]; b.T[i] = a.T?.[i] ?? 0; } l.setBody(b); }
abstract class Hung extends Stage {
  protected L: Lathe; protected t = 0; protected held = false; protected px = 0; protected py = 0; protected cap: Phaser.GameObjects.Image; protected halo: Phaser.GameObjects.Image; cx = CX; cy = GY - 6; rot = 0; protected next: Phaser.GameObjects.Container; protected left = false;
  constructor(h: Host, nextKey: string) {
    super(h); this.L = h.lathe; this.L.go.setVisible(true).setDepth(100); this.halo = this.img(CX, GY, 'glow', 41).setTint(0x7a3a8a).setBlendMode(ADD).setDisplaySize(860, 860).setAlpha(0.3); const sh = this.add(h.s.add.rectangle(0, 0, W, BENCH + 20, 0x140830, 0).setOrigin(0).setDepth(40)); this.tween({ targets: sh, fillAlpha: 0.56, duration: 450 });
    this.cap = this.img(0, 0, T('pipe'), 95).setOrigin(1, 0.5); this.next = this.add(lacquerButton(h.s, h.P, W - 118, h.rows.bottom - 34, h.tt(nextKey), () => { if (!this.left) { this.left = true; this.leave(); } }, { size: 32 })); h.pos.next = [W - 118, h.rows.bottom - 34];
  }
  protected abstract leave(): void;
  /** puts the glass so that its middle is at (cx, cy) */
  protected place(): void { const l = this.L, d = (l.body.L * l.zoom) / 2, r = this.rot; l.go.setRotation(r).setPosition(this.cx + Math.sin(r) * d, this.cy - Math.cos(r) * d); this.cap.setPosition(l.go.x, l.go.y).setRotation(r + Math.PI / 2).setScale(0.62 * Math.min(1.25, l.zoom)); }
  down(x: number, y: number): void { this.held = true; this.px = x; this.py = y; } move(x: number, y: number): void { this.px = x; this.py = y; } up(): void { this.held = false; }
}

/** SILVER. A little liquid runs over the walls as you tilt the ball; where it has been, glass is a mirror. */
export class Silver extends Hung {
  private lx = 0; private ly = 0; private slosh = 0; private sv = 0; private last = 0; private cover = 0; private full = false; private z0: number; private pour = 0; private flask: Phaser.GameObjects.Image; private jet: Phaser.GameObjects.Graphics; private sndT = 0; private lvl = 999; private noise = Float32Array.from({ length: GU }, (_, u) => 3 * Math.sin((u / GU) * 18.85) + 2.4 * Math.sin((u / GU) * 43.98 + 1)); private drain = 0; private rolled = 0;
  constructor(h: Host) { super(h, 'next'); freeze(this.L); this.z0 = this.L.zoom; this.rot = this.L.go.rotation; this.flask = this.img(CX + 330, GY - 420, T('flask'), 120).setScale(0.9).setAlpha(0); this.jet = this.add(h.s.add.graphics().setDepth(94)); h.master.goto(590, 0); const l = this.L; this.cx = l.go.x + (l.body.L * l.zoom) / 2; this.cy = l.go.y; }
  protected leave(): void { this.h.go('dip'); }
  down(x: number, y: number): void { super.down(x, y); this.lx = x; this.ly = y; }
  update(dt: number): void {
    this.t += dt; const { L, h } = this, b = L.body, T0 = b.T as Float32Array, z1 = fit(b); for (let i = 0; i < T0.length; i++) T0[i] *= Math.exp(-dt * 2.6); L.touchBody(); const k = clamp(this.t / 0.7), e = k * k * (3 - 2 * k); L.zoom = this.z0 + (z1 - this.z0) * e; this.cx = near(this.cx, CX, 6, dt); this.cy = near(this.cy, GY - 6, 6, dt); L.warm = 0.8;
    if (this.t < 0.7) this.rot = (-Math.PI / 2) * (1 - e); else {
      // finger: sideways tilts, up and down rolls
      const dx = this.held ? this.px - this.lx : 0, dy = this.held ? this.py - this.ly : 0; this.lx = this.px; this.ly = this.py; this.rot = this.held ? clamp(this.rot - dx / 88, -2.15, 2.15) : near(this.rot, 0, 2.2, dt); L.spin += dt * 0.9 + dy / 62 + Math.abs(dx) / 240; this.rolled += Math.abs(dx) + Math.abs(dy);
      if (this.pour < 1) { this.pour = Math.min(1, (this.t - 0.7) / 1.05); const a = clamp(this.pour * 4), q = clamp((1 - this.pour) * 6), nx = L.go.x, ny = L.go.y; this.flask.setAlpha(Math.min(a, q)).setPosition(nx + 92, ny - 74).setRotation(-1.95 * Math.min(1, a)); this.jet.clear(); if (this.pour > 0.2 && this.pour < 0.86) { this.jet.lineStyle(7, 0x8a98b8, 1).lineBetween(nx + 16, ny - 46, nx, ny + 60 * L.zoom).lineStyle(3, 0xffffff, 1).lineBetween(nx + 14, ny - 46, nx - 1, ny + 60 * L.zoom); } if (this.t - this.sndT > 0.3) { this.sndT = this.t; h.snd('gl.pour', 0.9); } if (this.pour >= 1) { this.jet.clear(); if ((h.sv.seen['h.silver'] ?? 0) < 2) { h.sv.seen['h.silver'] = (h.sv.seen['h.silver'] ?? 0) + 1; h.hint(h.tt('h.silver')); } } }
      this.liquid(dt);
    }
    this.place(); h.master.update(dt, 0);
  }
  /** a pendulum of liquid: its level is found so that the volume stays the same */
  private liquid(dt: number): void {
    const { L } = this; if (this.pour < 0.35) return; const acc = (this.rot - this.last) / Math.max(dt, 0.004); this.last = this.rot; this.sv += (-this.slosh * 46 - this.sv * 3.4 - acc * 5.2) * dt; this.slosh = clamp(this.slosh + this.sv * dt, -0.9, 0.9); if (Math.abs(this.sv) > 2.4 && this.t - this.sndT > 0.26) { this.sndT = this.t; this.h.snd('gl.slosh', clamp(Math.abs(this.sv) / 6), 0.9 + this.cover * 0.4); this.h.buzz(5); }
    const a = this.rot + this.slosh, gx = Math.sin(a), gy = Math.cos(a), want = 0.2 * clamp((this.pour - 0.35) * 2.2), b = L.body; if (this.drain > 0) this.drain += dt;
    let lo = -300, hi = 700; const pts: number[] = this.pts; let n = 0; for (let v = 2; v < GV; v += 5) { const t = v / GV, R = L.radius(t), y = t * b.L; for (let u = 0; u < 12; u++) { pts[n++] = Math.sin(u * 0.5236) * R * gx + y * gy; pts[n++] = R; } } let all = 0; for (let i = 1; i < n; i += 2) all += pts[i]; for (let j = 0; j < 12; j++) { const m = (lo + hi) / 2; let s = 0; for (let i = 0; i < n; i += 2) if (pts[i] > m) s += pts[i + 1]; if (s / all > want) lo = m; else hi = m; } const d = (lo + hi) / 2 + this.drain * 160; this.lvl = this.lvl > 900 ? d : near(this.lvl, d, 22, dt);
    L.pool = this.drain > 1.4 ? [0, 0, 0, 999] : [gx, gy, 0, this.lvl]; if (this.drain > 1.4) { if (sil0(L)) L.touchData(); return; } let c = 0; const sil = L.silver, nz = this.noise; L.eachCell((i, x, y) => { if (x * gx + y * gy > this.lvl + nz[i % GU]) sil[i] = Math.min(1, sil[i] + dt * 9); else if (this.drain > 0) sil[i] = Math.min(1, sil[i] + dt * 2.6); c += sil[i]; }); L.touchData(); this.cover = c / sil.length;
    /* narrow necks (bell, snowman) hold a dry spot no tilt can reach: patience closes it */ if (this.cover > 0.86 - 0.12 * clamp((this.t - 6) / 5) && !this.full) { this.full = true; this.drain = 0.01; this.h.snd('gl.mirror', 1); this.h.buzz([12, 40, 12]); this.h.master.say('m.silver', true); this.h.hint(''); for (let i = 0; i < 5; i++) this.after(i * 90, () => { const s = this.img(CX - 120 + i * 60, GY - 130 + (i % 2) * 90, 'spark', 130).setBlendMode(ADD).setScale(0.2); this.tween({ targets: s, scale: 2.6, alpha: 0, angle: 90, duration: 620 }); }); }
  }
  private pts: number[] = new Array(400).fill(0);
  get info(): object { return { cover: this.cover, rot: this.rot, pour: this.pour, full: this.full }; }
}

/** the last cells of a finished mirror */
const sil0 = (l: Lathe): boolean => { let c = false; for (let i = 0; i < l.silver.length; i++) if (l.silver[i] < 1) { l.silver[i] = 1; c = true; } return c; };
/** a row of round pots; returns a way to mark the chosen one */
function pots(st: Stage & { add: Stage['add']; img: Stage['img'] }, h: Host, cols: number[], y: number, x0: number, x1: number, key: string, onPick: (i: number) => void, rainbow = -1): (i: number) => void {
  const n = cols.length, step = Math.min(92, (x1 - x0) / n), L = (x0 + x1) / 2 - ((n - 1) * step) / 2, all = cols.map((c, i) => { const x = L + i * step, k = Math.min(1, step / 86), im = st.img(x, y, T('chip'), 300).setScale(k), fill = st.img(x, y, 'dot', 301).setTint(c).setDisplaySize(68 * k, 66 * k), gl = st.img(x, y, T('chipgloss'), 302).setScale(k); if (i === rainbow) { fill.setTint(0xff8aa8, 0xffe08a, 0x8ae0ff, 0xb09aff); } const z = st.add(h.s.add.zone(x, y, step, 100).setInteractive({ useHandCursor: true })); z.setDepth(303); z.on('pointerdown', () => { h.snd('gl.dab', 0.8, 0.9 + i * 0.07); onPick(i); mark(i); }); h.pos[key + i] = [x, y]; return { im, fill, gl, y, k }; }), mark = (j: number): void => all.forEach((a, i) => { const on = i === j, d = on ? -13 : 0; for (const o of [a.im, a.fill, a.gl]) o.y = a.y + d; a.im.setTint(on ? 0xffffff : 0xb8a0b0); }); return mark;
}

/** COLOUR. A copper vat: what is under the surface takes the dye, the longer the deeper. A swing makes the edge slant. */
export class Dip extends Hung {
  private vy: number; private sy: number; private oy = 0; private ly = 0; private lx = 0; private vx = 0; private col = 0; private cols: number[]; private wet = 0; private was = false; private surf: Phaser.GameObjects.Image; private front: Phaser.GameObjects.Image; private drips: Phaser.GameObjects.Particles.ParticleEmitter; private dripN = 0; private said = false; private y0 = 0; private wob = 0; private vk = 1; private dipped = false; private teach: (() => void) | null = null; private idle = 0;
  constructor(h: Host) {
    super(h, 'next'); this.rot = 0; this.cols = [...lacquers(h.sv).map((i) => LACQ[i]), 0xe4f0f4]; const chips = h.rows.bottom - 140; this.vy = Math.min(chips - 260, Math.round(BENCH + 70)); this.sy = this.vy; const vk = (this.vk = clamp((chips - 56 - (this.vy - 40)) / 330, 0.6, 1)); this.img(CX, this.vy - 12 * vk, T('vatback'), 90).setScale(vk); this.surf = this.img(CX, this.vy, T('dye'), 91).setScale(vk); this.front = this.img(CX, this.vy, T('dye'), 110).setScale(vk); this.front.setCrop(0, 46, 460, 46); this.img(CX, this.vy - 40 * vk, T('vat'), 111).setOrigin(0.5, 0).setScale(vk);
    this.drips = this.add(h.s.add.particles(0, 0, 'dot', { speedY: { min: 20, max: 60 }, gravityY: 1100, scaleX: 0.28, scaleY: 0.5, lifespan: 900, emitting: false, maxParticles: 30, tint: { onEmit: () => this.cols[this.col] } } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(105)); const mark = pots(this, h, this.cols, chips, 40, W - 40, 'dye', (i) => this.pickDye(i)); mark(0); this.pickDye(0); this.y0 = GY - 6 - 60; h.master.goto(596, 0); if ((h.sv.seen['h.dip'] ?? 0) < 2) { h.sv.seen['h.dip'] = (h.sv.seen['h.dip'] ?? 0) + 1; h.hint(h.tt('h.dip')); }
  }
  protected leave(): void { this.h.go('paint'); }
  private pickDye(i: number): void { this.col = i; for (const s of [this.surf, this.front]) s.setTint(this.cols[i]); }
  down(x: number, y: number): void { super.down(x, y); this.ly = y; this.lx = x; }
  update(dt: number): void {
    this.t += dt; const { L, h } = this, z = fit(L.body, 290, Math.min(330, this.vy - 210)); L.zoom = near(L.zoom, z, 7, dt); const len = L.body.L * L.zoom, low = this.vy + len / 2 - 26 - this.y0; this.idle = this.held || this.dipped ? 0 : this.idle + dt; if (!this.dipped && !this.teach && (this.t > 0.9 && (h.sv.seen['h.dip'] ?? 0) <= 2 || this.idle > 3.5)) this.teachDip(len); if (this.held) { const bottom = this.y0 + this.oy + len / 2, reach = this.py > bottom + 20 ? clamp(this.py - this.y0 - len / 2, -40, low) : -99; this.oy = clamp(this.oy + this.py - this.ly, -40, low); if (reach > this.oy) this.oy = near(this.oy, reach, 9, dt); this.vx = near(this.vx, (this.px - this.lx) / Math.max(dt, 0.004), 12, dt); this.ly = this.py; this.lx = this.px; } else { this.oy = near(this.oy, 0, 3.2, dt); this.vx = near(this.vx, 0, 6, dt); }
    this.rot = near(this.rot, clamp(-this.vx / 900, -0.62, 0.62), 7, dt); this.cy = near(this.cy, this.y0 + this.oy, 18, dt); this.cx = near(this.cx, CX, 6, dt); L.spin += dt * 0.7; this.place(); this.bob(dt, len);
    h.master.update(dt, 0);
  }
  private bob(dt: number, len: number): void {
    const { L, h } = this, sn = Math.sin(this.rot), cs = Math.cos(this.rot), nx = L.go.x, ny = L.go.y, z = L.zoom, bottom = ny + cs * len, under = bottom > this.sy + 4, c = this.cols[this.col], C = [(c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255], water = this.col === this.cols.length - 1, k = 1 - Math.exp(-dt * (water ? 4 : 2.1)); void nx;
    if (under !== this.was) { this.was = under; h.snd(under ? 'gl.dip' : 'gl.drip', 0.9, under ? 1 : 0.8); if (under) { h.buzz(12); if (!this.dipped) { this.dipped = true; this.teach?.(); this.teach = null; } } this.wob = 1; }
    if (under) { const tint = L.tint, d = (this.sy - ny) / z; L.eachCell((i, x, y) => { if (x * sn + y * cs > d) { const j = i * 3; for (let q = 0; q < 3; q++) tint[j + q] += ((water ? 1 : C[q]) - tint[j + q]) * k; } }); L.touchData(); this.wet = 1.2; if (!this.said && this.t > 1.5 && !water) { this.said = true; this.after(900, () => h.master.say('m.dip')); } }
    else if (this.wet > 0) { this.wet -= dt; this.dripN -= dt; if (this.dripN < 0) { this.dripN = 0.09 + (1.2 - this.wet) * 0.16; this.drips.emitParticleAt(L.go.x - sn * len, bottom - 3, 1); this.after(260, () => { this.wob = Math.max(this.wob, 0.35); if (Math.random() < 0.6) h.snd('gl.drip', 0.35, 1 + Math.random() * 0.7); }); } }
    this.wob = Math.max(0, this.wob - dt * 1.2); const w = 1 + Math.sin(this.t * 22) * 0.025 * this.wob; this.surf.setScale(this.vk, this.vk * w); this.front.setScale(this.vk, this.vk * w);
  }
  /** a ghost finger lowers the ball into the vat */
  private teachDip(len: number): void { const x = CX + 40, y = this.y0 + len * 0.45; this.teach = ghost(this, [[x, y], [x, this.vy + 70 * this.vk], [x, this.vy + 70 * this.vk]], 1300); }
  get info(): object { return { vy: this.vy, cy: this.cy, oy: this.oy, dipped: this.dipped }; }
}

/** PAINTING. The wheel turns the ball; the brush only has to be somewhere. */
export class Paint extends Hung {
  private tool: Brush = 'thin'; private col = 0; private wheel = 1; private sp = 0; private speed = 1; private op: Op | null = null; private st = { d: 0 }; private tx = 0; private ty = 0; private brush: Phaser.GameObjects.Image; private tipDot: Phaser.GameObjects.Image; private shaker: Phaser.GameObjects.Image; private sndT = 0; private grains: Phaser.GameObjects.Particles.ParticleEmitter; private icons: { b: Brush; c: Phaser.GameObjects.Container; y: number }[] = []; private potKill: (() => void) | null = null; private rad: { L: number; radius: (t: number) => number }; private go2: Phaser.GameObjects.Image; private wl?: Phaser.GameObjects.Text; private closed = false; private done = false; private vmin = 0; private vmax = 0; private rowY: [number, number]; private glCol = 0; private usedShard = false; private inside: Pots; private off = false; private painted = false; private teach: (() => void) | null = null;
  constructor(h: Host) {
    super(h, 'hang'); const l = this.L; this.rot = 0; this.cy = Math.min(this.cy, GY - 6); this.rad = { L: l.body.L, radius: (t) => l.radius(t) }; const y1 = h.rows.bottom - 150, y0 = y1 - 112; this.rowY = [y0, y1]; this.next.setPosition(W - 160, h.rows.bottom - 34); h.pos.next = [W - 160, h.rows.bottom - 34];
    this.brush = this.img(0, 0, T('brush'), 400).setOrigin(0.5, 0.01).setVisible(false); this.tipDot = this.img(0, 0, 'dot', 401).setVisible(false); this.shaker = this.img(0, 0, T('shaker'), 400).setVisible(false); this.grains = this.add(h.s.add.particles(0, 0, 'spark', { speedY: { min: 200, max: 330 }, speedX: { min: -34, max: 34 }, gravityY: 500, scale: { min: 0.1, max: 0.28 }, alpha: { start: 1, end: 0.2 }, lifespan: 620, emitting: false, maxParticles: 60, tint: { onEmit: () => (this.glCol === 9 ? [0xff8aa8, 0xffe08a, 0x8ae0ff][Math.floor(Math.random() * 3)] : GLIT[this.glCol]) } } as Phaser.Types.GameObjects.Particles.ParticleEmitterConfig).setDepth(140));
    const bs = brushes(h.sv), step = Math.min(98, (W - 40) / bs.length), x0 = CX - ((bs.length - 1) * step) / 2; bs.forEach((b, i) => this.icon(b, x0 + i * step, y0)); this.go2 = this.img(70, h.rows.bottom - 34, T('wheel'), 300).setInteractive({ useHandCursor: true }); this.go2.on('pointerdown', () => { this.speed = this.speed === 1 ? 2.1 : this.speed > 1 ? 0 : 1; h.snd('gl.ratchet', 1); h.snd('gl.spin', 0.7); }); h.pos.speed = [70, h.rows.bottom - 34];
    const ws = wheels(h.sv); if (ws.length > 1) { const y = h.rows.bottom - 34, c = this.add(lacquerButton(h.s, h.P, 208, y, '×1', () => { this.wheel = ws[(ws.indexOf(this.wheel) + 1) % ws.length]; this.wl?.setText('×' + this.wheel); h.snd('gl.ratchet', 1, 1.2); }, { size: 34, minW: 120, quiet: true })); this.wl = c.list.find((o) => o instanceof Phaser.GameObjects.Text) as Phaser.GameObjects.Text; h.pos.sym = [208, y]; }
    this.inside = new Pots(h); this.choose('thin'); h.master.goto(616, 10); if ((h.sv.seen['h.paint'] ?? 0) < 2) { h.sv.seen['h.paint'] = (h.sv.seen['h.paint'] ?? 0) + 1; h.hint(h.tt('h.paint')); this.after(900, () => { if (!this.painted) this.teach = ghost(this, [[this.cx + 14, this.cy + 118]], 1600); }); }
  }
  private icon(b: Brush, x: number, y: number): void {
    const s = this.h.s, k = `ic.${b}`, tx = this.h.art.tex(k, 90, 92, (c) => {
      const r = 38; c.fillStyle = 'rgba(16,6,30,0.45)'; c.beginPath(); c.arc(45, 50, r + 2, 0, 7); c.fill(); c.fillStyle = '#4a1f46'; c.beginPath(); c.arc(45, 45, r, 0, 7); c.fill(); c.strokeStyle = '#f0b44a'; c.lineWidth = 3; c.stroke(); c.save(); c.beginPath(); c.arc(45, 45, r - 3, 0, 7); c.clip(); c.strokeStyle = c.fillStyle = '#fff0d6'; c.lineCap = 'round';
      const wave = (dy: number, w: number): void => { c.lineWidth = w; c.beginPath(); for (let i = 0; i <= 20; i++) c.lineTo(14 + i * 3.1, 46 + dy + Math.sin(i * 0.63) * 8); c.stroke(); };
      if (b === 'thin') wave(0, 4); if (b === 'broad') wave(0, 14); if (b === 'dots') for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(17 + i * 14, 46 + Math.sin(i * 1.4) * 8, 4.6, 0, 7); c.fill(); } if (b === 'comb') for (const d of [-12, 0, 12]) wave(d, 3.4);
      if (b === 'rag') { c.fillStyle = '#e8d8c8'; c.beginPath(); c.moveTo(20, 32); c.quadraticCurveTo(44, 18, 68, 32); c.quadraticCurveTo(62, 50, 70, 64); c.quadraticCurveTo(44, 56, 22, 66); c.quadraticCurveTo(28, 48, 20, 32); c.fill(); c.strokeStyle = '#c8322e'; c.lineWidth = 3; c.beginPath(); c.moveTo(24, 38); c.quadraticCurveTo(44, 27, 65, 38); c.moveTo(26, 60); c.quadraticCurveTo(44, 51, 66, 58); c.stroke(); }
      if (b === 'varn') { c.fillStyle = '#ffd890'; c.beginPath(); c.moveTo(45, 18); c.bezierCurveTo(68, 46, 62, 68, 45, 68); c.bezierCurveTo(28, 68, 22, 46, 45, 18); c.fill(); c.fillStyle = 'rgba(255,255,255,0.8)'; c.beginPath(); c.ellipse(37, 50, 4, 9, 0.3, 0, 7); c.fill(); }
      if (b === 'glit') for (const [x1, y1, q] of [[34, 34, 13], [58, 44, 10], [40, 60, 9], [60, 24, 6], [24, 50, 5]]) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, w = i % 2 ? q * 0.32 : q; c.lineTo(x1 + Math.cos(a) * w, y1 + Math.sin(a) * w); } c.fill(); } c.restore();
    }, 1.5), im = s.add.image(0, 0, tx).setScale(1 / 1.5), c = this.add(s.add.container(x, y, [im]).setDepth(300).setSize(96, 104).setInteractive({ useHandCursor: true })); c.on('pointerdown', () => { this.h.snd('gl.click', 0.5); this.choose(b); }); this.icons.push({ b, c, y }); this.h.pos['t.' + b] = [x, y];
  }
  private choose(b: Brush): void {
    const was = this.tool, first = !this.potKill; this.tool = b; for (const i of this.icons) { i.c.y = i.y - (i.b === b ? 14 : 0); i.c.setScale(i.b === b ? 1.12 : 0.92); } const kind = (q: Brush): number => (q === 'glit' ? 2 : q === 'varn' || q === 'rag' ? 1 : 0); if (!first && kind(was) === kind(b)) return; this.potKill?.(); const k = kind(b), y = this.rowY[1]; this.inside = new Pots(this.h); const P = this.inside; this.potKill = () => P.destroy(); if (k === 1) return;
    if (k === 0) { const e = enamels(this.h.sv); this.col = e.includes(this.col) ? this.col : 0; P.row(e.map((i) => ENAMEL[i]), y, 'pot', (i) => { this.col = e[i]; })(e.indexOf(this.col)); } else { const g = GLIT.map((_, i) => i); const sh = this.h.sv.shards > 0; P.row([...g.map((i) => GLIT[i]), ...(sh ? [0xffffff] : [])], y, 'glit', (i) => { this.glCol = i < g.length ? i : 9; }, sh ? g.length : -1)(0); this.glCol = 0; if ((this.h.sv.seen['h.glit'] ?? 0) < 2) { this.h.sv.seen['h.glit'] = (this.h.sv.seen['h.glit'] ?? 0) + 1; this.h.hint(this.h.tt('h.glit')); } }
  }
  destroy(): void { this.potKill?.(); super.destroy(); }
  /** the tip works above the thumb */
  private aim(): [number, number] { return [this.px - 14, this.py - 118]; }
  down(x: number, y: number): void { if (this.done) return; super.down(x, y); if (y > this.rowY[0] - 62) { this.held = false; return; } [this.tx, this.ty] = this.aim(); this.st = { d: 0 }; this.op = null; this.closed = false; }
  up(): void { this.held = false; this.endOp(); }
  private endOp(): void { const o = this.op; this.op = null; if (!o) return; const vs = o.p.filter((_, i) => i % 2); let turns = 0, d = 0, l = vs[0]; for (const v of vs) if (Math.abs(v - l) > 7) { const q = v > l ? 1 : -1; if (d && q !== d) turns++; d = q; l = v; } if (turns >= 4 && BRUSH.indexOf(this.tool) < 4) this.h.master.say('m.wave'); }
  update(dt: number): void {
    this.t += dt; const { L, h } = this; L.zoom = near(L.zoom, fit(L.body, 360, Math.min(410, this.rowY[0] - 330)), 7, dt); this.sp = near(this.sp, this.done ? 1.2 : this.speed * 1.95, 3, dt); L.spin += this.sp * dt; this.go2.rotation += this.sp * dt; this.cx = near(this.cx, CX - 8, 6, dt); this.cy = near(this.cy, GY - 14, 6, dt); this.rot = near(this.rot, 0, 6, dt); this.place(); if (this.done) this.cap.setPosition(L.go.x, L.go.y + 8).setRotation(0).setScale(this.capK);
    const on = this.held && !this.done, gl = this.tool === 'glit'; this.brush.setVisible(on && !gl); this.tipDot.setVisible(on && !gl && this.tool !== 'rag' && this.tool !== 'varn'); this.shaker.setVisible(on && gl);
    if (on) {
      const [ax, ay] = this.aim(), d = Math.hypot(ax - this.tx, ay - this.ty), lazy = gl ? 0 : 5; if (d > lazy) { const k = ((d - lazy) / d) * (1 - Math.exp(-dt * 30)); this.tx += (ax - this.tx) * k; this.ty += (ay - this.ty) * k; } // a lazy brush: trembling of the hand is not painted
      this.brush.setPosition(this.tx, this.ty).setRotation(-0.13 + clamp((ax - this.tx) / 90, -0.3, 0.3)).setTint(0xffffff); this.tipDot.setPosition(this.tx, this.ty + 12).setTint(ENAMEL[this.col]).setDisplaySize(20, 30); if (gl) this.sprinkle(dt); else this.stroke(); this.brush.setAlpha(this.off && !gl ? 0.45 : 1); this.tipDot.setAlpha(this.off ? 0.3 : 1);
    }
    h.master.update(dt, 0);
  }
  private capK = 0.6;
  private stroke(): void {
    const { L, h } = this, q = L.pick(this.tx, this.ty); this.off = !q; if (!q) { this.endOp(); return; } if (!this.painted) { this.painted = true; this.teach?.(); this.teach = null; } const u = q.u * PU, v = q.t * PV, t = this.tool;
    if (t === 'varn' || t === 'rag') { const R = q.R, rho = RHO[t]; for (let dv = -8; dv <= 8; dv++) for (let du = -14; du <= 14; du++) { const x = (du / GU) * 6.283 * R, y = (dv / GV) * L.body.L; if (x * x + y * y > rho * rho) continue; const b = Math.round(q.t * GV) + dv; if (b < 0 || b >= GV) continue; const i = b * GU + (((Math.round(q.u * GU) + du) % GU) + GU) % GU; if (t === 'varn') L.varn[i] = Math.min(1, L.varn[i] + 0.35); else { L.varn[i] = 0; L.glit[i] = 0; } } L.touchData(); if (this.h.s.time.now - this.sndT > 230) { this.sndT = this.h.s.time.now; h.snd(t === 'varn' ? 'gl.sing' : 'gl.squeeze', t === 'varn' ? 0.35 : 0.6, NOTE(q.t) * 0.5); } if (t === 'varn') return; }
    if (!this.op) { this.op = { b: BRUSH.indexOf(t), c: this.col, k: t === 'rag' ? 1 : this.wheel, p: [u, v] }; h.ops.push(this.op); this.st = { d: 0 }; paintOp(L.paint, this.rad, this.op, 0, this.st); this.vmin = this.vmax = v; L.touchPaint(); h.snd('gl.dab', 0.5, NOTE(q.t)); return; }
    const p = this.op.p, n = p.length; if (Math.hypot(u - p[n - 2], v - p[n - 1]) < 1.6) return; if (Math.abs(u - p[n - 2]) > PU * 0.4) { this.endOp(); return; } p.push(u, v); paintOp(L.paint, this.rad, this.op, n / 2, this.st); L.touchPaint(); this.vmin = Math.min(this.vmin, v); this.vmax = Math.max(this.vmax, v); if (t === 'rag') return;
    const now = h.s.time.now; if (now - this.sndT > 200) { this.sndT = now; h.snd('gl.sing', 0.9, NOTE(q.t)); }
    if (!this.closed && Math.abs(u - p[0]) * this.wheel > PU + 6) { this.closed = true; if (this.vmax - this.vmin < 13 && this.wheel === 1) { h.snd('gl.ring', 1, NOTE(q.t)); h.buzz(14); this.glint(q.t); h.master.say('m.ring'); } else h.snd('gl.ting', 0.5, NOTE(q.t)); } if (n > 2600) { this.endOp(); }
  }
  /** light runs round a finished ring */
  private glint(t: number): void { const { L } = this, R = L.radius(t) * L.zoom, y = L.go.y + t * L.body.L * L.zoom, s = this.img(this.cx - R, y, 'spark', 130).setBlendMode(ADD).setScale(1.5); this.tween({ targets: s, x: this.cx + R, angle: 200, duration: 460, ease: 'Sine.easeInOut', onComplete: () => s.setVisible(false) }); }
  private sprinkle(dt: number): void {
    const { L, h } = this, x = this.px, y = this.py - 190; this.shaker.setPosition(x + Math.sin(this.t * 34) * 4, y).setRotation(Math.PI + Math.sin(this.t * 34) * 0.14); this.grains.emitParticleAt(x + (Math.random() - 0.5) * 60, y + 46, 2); let hit = 0; const c = this.glCol === 9 ? 0xffffff : GLIT[this.glCol];
    for (let i = 0; i < 26; i++) { const gx = x + (Math.random() - 0.5) * 150, gy = y + 40 + Math.random() * 420, q = L.pick(gx, gy); if (!q) continue; const j = Math.min(GV - 1, Math.floor(q.t * GV)) * GU + (((Math.floor(q.u * GU) % GU) + GU) % GU); if (L.varn[j] < 0.2) continue; for (const k of [j, j + 1 < GU * GV ? j + 1 : j]) if (L.varn[k] > 0.2) { L.glit[k] = Math.min(0.85, L.glit[k] + 0.4); L.gcol[k * 3] = c >> 16; L.gcol[k * 3 + 1] = (c >> 8) & 255; L.gcol[k * 3 + 2] = c & 255; } hit++; }
    if (hit) { L.touchData(); if (this.glCol === 9) { L.shard = 1; this.usedShard = true; } else L.shard = 0; if (Math.random() < 0.02) h.master.say('m.glit'); } if (this.t - this.sndT > (hit ? 0.12 : 0.24) || this.sndT > this.t) { this.sndT = this.t; h.snd('gl.glitter', hit ? 1 : 0.4, 1 + dt); }
  }
  /** the golden cap */
  protected leave(): void {
    const { h } = this; this.done = true; this.endOp(); this.held = false; h.hint(''); h.master.hush(); if (this.usedShard) h.sv.shards = Math.max(0, h.sv.shards - 1); const k = Math.min(1.1, 0.72 * Math.max(0.75, this.L.zoom)); this.cap.setTexture(T('cap')).setOrigin(0.5, 0.86).setDepth(120); this.capK = k * 2.4; this.tween({ targets: this, capK: k, duration: 300, ease: 'Cubic.easeIn', onComplete: () => { h.snd('gl.click', 1, 0.8); h.snd('gl.ting', 0.9, 1.1); h.buzz(18); } }); this.after(720, () => h.go('result'));
  }
  get info(): object { return { tool: this.tool, col: this.col, wheel: this.wheel, ops: this.h.ops.length, sp: this.sp, rowY: this.rowY }; }
}
const BRUSH: Brush[] = ['thin', 'broad', 'dots', 'comb', 'rag'];
/** the row of colours, replaced as a whole when another tool needs other colours */
class Pots extends Stage { row(cols: number[], y: number, key: string, f: (i: number) => void, rainbow = -1): (i: number) => void { return pots(this, this.h, cols, y, 30, W - 30, key, f, rainbow); } }
