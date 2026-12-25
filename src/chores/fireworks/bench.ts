import Phaser from 'phaser';
import { FONT_UI, H, W } from '../../core/style';
import { quality as pic } from '../../core/quality';
import { lacquerButton } from '../../fair';
import { face, BENCH, PD, SHELL, T } from './art';
import { capacity, K, kinds, pack, read, SALTS, salts, turns, unpack, type Design, type Pellet } from './data';
import { balance, outline } from './figures';
import { ADD, Stage, type Host } from './stage';

/** Everything on the table that must survive a test shot. */
export interface Tray { ps: Pellet[]; w: 1 | 2 | 3; c: number; k: number; turn: number; undo: number[]; chalk: boolean }
export const fresh = (h: Host): Tray => ({ ps: [], w: 2, c: h.wish?.id === 'granny' ? 0 : h.wish?.id === 'forester' ? 2 : 1, k: 0, turn: h.wish?.chalk && h.wish.chalk !== 'ring' ? (['heart', 'tree', 'balloon', 'cat', 'gift', 'bird', 'letter', 'saturn'].includes(h.wish.chalk) ? 2 : 1) : 6, undo: [], chalk: false });
interface Ball { x: number; y: number; vx: number; vy: number; z: number; a: number; c: number; k: number; c2: number; g: number; im: Phaser.GameObjects.Image; coat: Phaser.GameObjects.Image }
const Y0 = H, CX = SHELL.x, CY = Y0 + SHELL.y, LIFT = 74, LIM = SHELL.r - PD * 0.4, DIST = PD * 0.98;

/**
 * THE TABLE. A paper shell cut open, bran inside. The scoop pours pellets above the thumb: they drop, roll a little, push their neighbours and settle.
 * The turntable repeats the hand around the middle, so a scribble becomes a snowflake. A pellet of another salt poured over an old one coats it:
 * the coat burns first. No preview: the sky answers.
 */
export class Bench extends Stage {
  private balls: Ball[] = []; private spare: [Phaser.GameObjects.Image, Phaser.GameObjects.Image][] = []; private scoop: Phaser.GameObjects.Image; private shine: Phaser.GameObjects.Image; private charge: Phaser.GameObjects.Image; private rim: Phaser.GameObjects.Graphics; private chalkG: Phaser.GameObjects.Graphics; private dialG: Phaser.GameObjects.Graphics; private dialT: Phaser.GameObjects.Text; private keg: Phaser.GameObjects.Graphics; private selC: Phaser.GameObjects.Image; private selK: Phaser.GameObjects.Image; private jarX: number[] = []; private kindX: number[] = []; private tool: 'scoop' | 'broom' = 'scoop'; private broom: Phaser.GameObjects.Image; private selB!: Phaser.GameObjects.Image; private fx = 0; private fy = 0; private vx = 0; private vy = 0; private px = 0; private py = 0; private acc = 0; private busy = 0; private held = false; private pouring = false; private awake = 0; private group = 1; private tick = 0; private full = false; private cs: number[]; private ks: number[]; private balloon?: Phaser.GameObjects.Image; private idle = 0; private strokes = 0; gone = false; private dots: Phaser.GameObjects.Image[] = []; private kindBalls: Phaser.GameObjects.Image[] = [];
  readonly info = { n: 0, cap: 0, moving: 0 };
  constructor(h: Host, readonly t: Tray) {
    super(h); const s = h.s, D = 260; this.cs = salts(h.sv); this.ks = kinds(h.sv); if (!this.cs.includes(t.c)) t.c = 1; if (!this.ks.includes(t.k)) t.k = 0; this.info.cap = capacity(h.sv);
    this.img(0, Y0, T('table'), 250).setOrigin(0); this.img(CX, CY, T('shell'), D); this.charge = this.img(CX, CY, T('charge'), D + 1); this.chalkG = this.add(s.add.graphics().setDepth(D + 2)); this.rim = this.add(s.add.graphics().setDepth(D + 2)); this.setCharge(false);
    const cap = this.info.cap, atlas = T('pellets'); for (let i = 0; i < cap; i++) { const a = this.img(0, 0, atlas, D + 4, 'p0').setVisible(false), b = this.img(0, 0, atlas, D + 5, 'p8').setVisible(false); this.spare.push([a, b]); }
    // jars and trays
    const row = (n: number, i: number): number => { const g = Math.min(86, 690 / n); return CX + (i - (n - 1) / 2) * g; }, jy = Y0 + 592, ky = Y0 + 690; this.selC = this.img(0, jy + 4, T('ringsel'), D + 3); this.selK = this.img(0, ky, T('ringsel'), D + 5); this.selC.setBlendMode(ADD); this.selK.setBlendMode(ADD);
    this.cs.forEach((c, i) => { const x = row(this.cs.length, i); this.jarX.push(x); this.img(x, jy, T('salt' + c), D + 4).setScale(1 / 1.4); h.pos['c' + c] = [x, jy - BENCH]; }); this.ks.forEach((k, i) => { const x = row(this.ks.length, i); this.kindX.push(x); this.img(x, ky, T('tray'), D + 4).setScale(1 / 1.4); this.kindBalls.push(this.img(x, ky, atlas, D + 6, 'p' + k).setScale(0.92)); h.pos['k' + k] = [x, ky - BENCH]; });
    // corners: turntable, powder, broom, undo
    const L = 62, R = W - 62, up = Y0 + 72, lo = Y0 + 478; this.img(L, up, T('dial'), D + 3); this.dialG = this.add(s.add.graphics({ x: L, y: up }).setDepth(D + 4)); this.dialT = this.add(s.add.text(L, up, '', { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: '#fff1d6' }).setOrigin(0.5).setDepth(D + 5)); this.img(R, up, T('keg'), D + 3).setScale(1 / 1.3); this.keg = this.add(s.add.graphics({ x: R, y: up }).setDepth(D + 4)); this.img(L, lo, T('knob'), D + 3).setScale(0.92); this.selB = this.img(L, lo, T('ringsel'), D + 3).setBlendMode(ADD).setTint(0xffe0a0).setVisible(false); this.broom = this.img(L, lo, T('broom'), D + 4).setScale(0.72); this.img(R, lo, T('knob'), D + 3).setScale(0.92); this.img(R, lo, T('undo'), D + 4).setScale(0.74);
    Object.assign(h.pos, { dial: [L, up - BENCH], keg: [R, up - BENCH], broom: [L, lo - BENCH], undo: [R, lo - BENCH], shell: [CX, CY - BENCH] });
    this.scoop = this.img(0, 0, T('scoop'), D + 20).setOrigin(0.5, 0.2).setScale(1 / 1.2).setVisible(false); this.shine = this.img(0, 0, 'glow', D + 19).setBlendMode(ADD).setVisible(false);
    const go = this.add(lacquerButton(s, h.P, CX, Y0 + BENCH - 58, h.tt('fire'), () => this.fire(), { size: 36, minW: 250 })); h.pos.fire = [go.x, go.y - BENCH]; for (const p of t.ps) this.drop(p, 0, 0, 0); this.draw(); this.count(); if (t.chalk) this.drawChalk(false);
    if (h.wish) { const f = this.img(W - 62, h.rows.top + 42 + BENCH, T('badge'), 1300).setScale(0.86), p = this.img(W - 62, h.rows.top + 42 + BENCH, h.art.person(h.wish.id), 1301); const kid = p.height; void kid; face(p, h.wish.id); void f; h.pos.who = [W - 62, h.rows.top + 42]; }
    if (h.wish && !t.ps.length) this.remind(h.sv.made === 0 ? 4600 : 350);
    if (h.sv.made === 0 && !t.ps.length) this.teach('h.pour'); else if (!t.ps.length) this.after(500, () => h.master.say(h.wish?.chalk ? 'm.chalkme' : 'm.hello', true)); if (!t.ps.length && h.sv.made > 3 && (Math.random() < 0.16 || h.q.has('fwBalloon'))) this.after(h.q.has('fwBalloon') ? 900 : 9000 + Math.random() * 9000, () => this.balloonDay());
  }
  /** at the table the customer's words are gone: say them again by the portrait, chalk the very first figure, and make the pellets the wish is about glow */
  private remind(ms: number): void {
    const h = this.h, w = h.wish; if (!w) return; const [px, py] = h.pos.who; this.after(ms, () => { if (!this.gone && !this.t.ps.length && !this.balls.length) this.bubble(px - 80, py + BENCH + 290, h.tt(`w.${w.id}.ask`), 2400); });
    if (h.sv.made === 0 && w.chalk && !this.t.chalk) this.after(1500, () => { if (!this.gone && !this.t.chalk) this.drawChalk(); });
    const loud = ({ dunya: 1, boy: 3 } as Record<string, number>)[w.id]; if (loud) this.after(ms + 900, () => { if (!this.gone && this.t.w !== loud) this.tween({ targets: this.keg, scale: { from: 1, to: 1.45 }, duration: 380, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }); });
    const want = ({ poet: K.willow, sneg: K.snow, boy: K.crackle, watchman: K.sleep, birdman: K.sleep } as Record<string, number>)[w.id], i = want === undefined ? -1 : this.ks.indexOf(want); if (i < 0) return; const b = this.kindBalls[i];
    this.after(ms + 300, () => { if (!this.gone && this.t.k !== want) this.tween({ targets: b, scale: { from: 0.92, to: 1.3 }, duration: 380, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }); });
  }
  /** on a short screen the hint would cover the master, so he says it himself */
  private teach(k: string): void { if (this.taught === k) return; this.taught = k; if (H < 1300) this.after(k === 'h.pour' ? 900 : 1, () => this.h.master.text(this.h.tt(k), 4200)); else this.h.hint(this.h.tt(k)); }
  private taught = '';
  // ───────────── pellets ─────────────
  private drop(p: Pellet, vx: number, vy: number, z = 1): Ball | null {
    const im = this.spare.pop(); if (!im) return null; const [a, b] = im, q: Ball = { x: (p.x / 100) * LIM, y: (p.y / 100) * LIM, vx, vy, z, a: Math.random() * 360, c: p.c, k: p.k, c2: p.c2, g: this.group, im: a, coat: b }; this.balls.push(q); this.look(q); this.place(q); this.awake = 0.9; return q;
  }
  private look(q: Ball): void { q.im.setFrame('p' + q.k).setTint(SALTS[q.c2 >= 0 ? q.c2 : q.c]).setVisible(true); q.coat.setTint(SALTS[q.c]).setVisible(q.c2 >= 0); }
  private place(q: Ball): void { const s = (PD / 40 / 1.5) * 1.34 * (1 + q.z * 0.7); q.im.setPosition(CX + q.x, CY + q.y - q.z * 26).setScale(s).setAngle(q.k === K.snow || q.k === K.star ? q.a : q.a * 0.15); if (q.c2 >= 0) q.coat.setPosition(q.im.x, q.im.y).setScale(s); }
  /** the hand and its copies around the middle */
  private spots(x: number, y: number): [number, number][] { const n = this.t.turn; if (n === 1) return [[x, y]]; if (n === 2) return Math.abs(x) < DIST * 0.5 ? [[0, y]] : [[x, y], [-x, y]]; if (Math.hypot(x, y) < DIST * (n > 6 ? 1.2 : 0.8)) return [[0, 0]]; return Array.from({ length: n }, (_, i): [number, number] => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [x * c - y * s, x * s + y * c]; }); }
  private pour(x: number, y: number): void {
    if (Math.hypot(x, y) > LIM + 8) return; const t = this.t; let put = 0, coat = 0; const vx = Phaser.Math.Clamp(this.vx * 0.1, -70, 70), vy = Phaser.Math.Clamp(this.vy * 0.1, -70, 70), sp = this.spots(x, y);
    sp.forEach(([X, Y], i) => {
      let near: Ball | null = null, d = 99; for (const q of this.balls) { const e = Math.hypot(q.x - X, q.y - Y); if (e < d) { d = e; near = q; } }
      if (near && d < DIST * 0.66) { if (near.c !== t.c && near.g !== this.group) { near.c2 = near.c2 >= 0 ? near.c2 : near.c; near.c = t.c; if (near.c2 === near.c) near.c2 = -1; near.g = this.group; near.z = 0.25; this.look(near); this.awake = 0.4; coat++; } else if (near.k !== t.k && near.g !== this.group) { near.k = t.k; near.g = this.group; this.look(near); coat++; } return; }
      if (this.balls.length >= this.info.cap) { if (!this.full) { this.full = true; this.h.master.say('m.full'); this.h.buzz(20); } return; }
      const a = t.turn > 2 && sp.length > 1 ? (i / t.turn) * 6.283 : 0, m = t.turn === 2 && i === 1 ? -1 : 1; this.drop({ x: (X / LIM) * 100, y: (Y / LIM) * 100, c: t.c, k: t.k, c2: -1 }, (vx * Math.cos(a) - vy * Math.sin(a)) * m, vx * Math.sin(a) + vy * Math.cos(a)); put++;
    });
    if (put && this.tick <= 0) { this.h.snd('fw.pellet', 0.55, 0.8 + (1 - Math.hypot(x, y) / LIM) * 0.7 + Math.random() * 0.06); this.tick = 0.045; this.h.buzz(4); } if (coat) { this.h.snd('fw.coat', 0.6, 0.9 + Math.random() * 0.3); if (this.strokes++ === 0) this.h.master.say('m.coat'); } if (put || coat) this.count();
  }
  private sweep(x: number, y: number): void { let n = 0; for (const [X, Y] of this.spots(x, y)) for (let i = this.balls.length - 1; i >= 0; i--) if (Math.hypot(this.balls[i].x - X, this.balls[i].y - Y) < 25) { this.remove(i); n++; } if (n) { this.h.snd('fw.bran', 0.8, 0.9 + Math.random() * 0.2); this.count(); } }
  private remove(i: number): void { const q = this.balls[i]; q.im.setVisible(false); q.coat.setVisible(false); this.spare.push([q.im, q.coat]); this.balls.splice(i, 1); this.full = false; }
  private relax(dt: number): void {
    const b = this.balls, n = b.length, drag = Math.exp(-7 * dt); let v = 0; for (const q of b) { q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.vx * dt * 5; q.vx *= drag; q.vy *= drag; q.z = Math.max(0, q.z - dt * 7); v = Math.max(v, Math.abs(q.vx) + Math.abs(q.vy)); }
    for (let it = 0; it < 2; it++) { for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const p = b[i], q = b[j], dx = q.x - p.x, dy = q.y - p.y; if (dx > DIST || dx < -DIST || dy > DIST || dy < -DIST) continue; const d2 = dx * dx + dy * dy; if (d2 >= DIST * DIST) continue; const d = Math.sqrt(d2) || 0.01, k = ((DIST - d) / d) * 0.24; p.x -= dx * k; p.y -= dy * k; q.x += dx * k; q.y += dy * k; } for (const q of b) { const d = Math.hypot(q.x, q.y); if (d > LIM) { q.x *= LIM / d; q.y *= LIM / d; } } } this.info.moving = v;
  }
  private count(): void { const n = (this.info.n = this.balls.length), k = n / this.info.cap, g = this.rim.clear(); g.lineStyle(9, 0x1a0c1c, 0.5).beginPath().arc(CX, CY, SHELL.R - 11, 0.9, 2.24).strokePath(); if (n) g.lineStyle(7, k > 0.98 ? 0xff7a50 : 0xffd070, 1).beginPath().arc(CX, CY, SHELL.R - 11, 2.24 - 1.34 * k, 2.24).strokePath(); if (this.h.sv.made === 0 && n > 20 && !this.t.undo.length) this.teach('h.more'); }
  // ───────────── table things ─────────────
  private draw(): void {
    const t = this.t; this.selC.setPosition(this.jarX[this.cs.indexOf(t.c)], this.selC.y).setTint(SALTS[t.c]); this.selK.setX(this.kindX[this.ks.indexOf(t.k)]); this.kindBalls.forEach((b) => b.setTint(SALTS[t.c])); this.selB.setVisible(this.tool === 'broom'); this.selC.setVisible(this.tool !== 'broom'); this.selK.setVisible(this.tool !== 'broom'); this.broom.setAngle(this.tool === 'broom' ? -18 : 0).setTint(this.tool === 'broom' ? 0xffffff : 0xb8a8c8);
    const g = this.dialG.clear(), n = t.turn; if (n === 2) { g.lineStyle(3, 0xffd890, 0.9).lineBetween(0, -34, 0, -17).lineBetween(0, 17, 0, 34); } for (let i = 0; i < (n === 2 ? 0 : n); i++) { const a = (i / n) * 6.283 - 1.5708; g.fillStyle(0xffd890, 1).fillCircle(Math.cos(a) * 30, Math.sin(a) * 30, n > 8 ? 3.4 : 4.6); } this.dialT.setText('×' + n); const q = this.keg.clear(); for (let i = 0; i < 3; i++) q.fillStyle(0x140a20, 0.8).fillCircle(-22 + i * 22, 8, 9).fillStyle(i < t.w ? 0xffc850 : 0x4a3a4a, 1).fillCircle(-22 + i * 22, 8, 6.5);
  }
  private setCharge(live = true): void { const s = [0.55, 0.85, 1.25][this.t.w - 1]; if (live) this.tween({ targets: this.charge, scale: s, duration: 320, ease: 'Back.easeOut' }); else this.charge.setScale(s); }
  /** the master draws the outline of what was asked for */
  private drawChalk(slow = true): void { const f = this.h.wish?.chalk, o = f && outline(f); if (!o) return; this.t.chalk = true; const g = this.chalkG.clear(); let i = 0; const dot = (): void => { const [x, y] = o[i++]; g.fillStyle(0xf6f0ff, 0.6).fillCircle(CX + x * LIM * 0.84, CY + y * LIM * 0.84, 3.4).fillStyle(0xf6f0ff, 0.22).fillCircle(CX + x * LIM * 0.84 + 1, CY + y * LIM * 0.84, 6); }; if (!slow) { while (i < o.length) dot(); return; } const step = (): void => { for (let k = 0; k < 3 && i < o.length; k++) dot(); if (i < o.length) this.after(24, step); }; step(); this.h.snd('fw.paper', 0.5, 1.4); }
  private balloonDay(): void { if (this.held) { this.after(2500, () => this.balloonDay()); return; } const im = (this.balloon = this.img(-60, Y0 - 210, T('balloon'), 238).setScale(0.8)); this.h.master.say('m.balloon', true); this.h.master.brow = 1; this.after(650, () => this.h.master.hide(true)); this.h.snd('fw.squeak', 0.8); this.tween({ targets: im, x: W + 80, duration: 9500, ease: 'Sine.easeInOut' }); this.tween({ targets: im, y: Y0 - 250, angle: 7, duration: 1500, yoyo: true, repeat: 3, ease: 'Sine.easeInOut' }); this.after(8200, () => { this.h.master.hide(false); this.balloon = undefined; this.after(700, () => this.h.master.say('m.calm', true)); }); }
  // ───────────── one finger ─────────────
  down(x: number, sy: number): void {
    const y = sy + BENCH; this.held = true; this.idle = 0; this.fx = this.px = x; this.fy = this.py = y; this.vx = this.vy = 0; this.acc = 0; const h = this.h, near = (k: string, r = 52): boolean => { const p = h.pos[k]; return !!p && Math.hypot(x - p[0], sy - p[1]) < r; };
    if (this.balloon && Math.hypot(x - this.balloon.x, y - this.balloon.y + 40) < 80) { this.tween({ targets: this.balloon, y: this.balloon.y - 260, duration: 1500 }); h.snd('fw.squeak', 1, 1.2); return; }
    if (h.wish && near('who', 60)) { this.bubble(x - 60, y + 150, h.tt(`w.${h.wish.id}.ask`)); h.snd('fw.jar', 0.5); return; }
    if (near('dial', 58)) { const a = turns(h.sv); this.t.turn = a[(a.indexOf(this.t.turn) + 1) % a.length]; h.snd('fw.dial', 1); h.buzz(10); this.draw(); if (this.t.turn === 1) h.master.say('m.one'); return; }
    if (near('keg', 58)) { this.t.w = ((this.t.w % 3) + 1) as 1; h.snd('fw.powder', 1, 1.2 - this.t.w * 0.12); h.buzz(12); this.setCharge(); this.draw(); h.master.say('m.w' + this.t.w); h.master.brow = this.t.w / 3; return; }
    if (near('broom', 52)) { this.tool = this.tool === 'broom' ? 'scoop' : 'broom'; h.snd('fw.bran', 1); this.draw(); return; }
    if (near('undo', 52)) { const g = this.t.undo.pop() ?? this.balls[this.balls.length - 1]?.g; let n = 0; for (let i = this.balls.length - 1; i >= 0; i--) if (this.balls[i].g === g) { this.remove(i); n++; } if (n) h.snd('fw.bran', 1, 0.8); this.count(); return; }
    if (y > Y0 + 542 && y < Y0 + 642) { const i = this.pick(this.jarX, x); if (i >= 0) { this.t.c = this.cs[i]; this.tool = 'scoop'; h.snd('fw.jar', 0.9, 0.85 + i * 0.07); h.buzz(8); this.draw(); this.salt(i); } this.lift(); return; }
    if (y >= Y0 + 642 && y < Y0 + 742) { const i = this.pick(this.kindX, x); if (i >= 0) { this.t.k = this.ks[i]; this.tool = 'scoop'; h.snd('fw.pellet', 1, 0.8 + i * 0.08); h.buzz(8); this.draw(); const b = this.kindBalls[i]; this.tween({ targets: b, scale: { from: 1.3, to: 0.92 }, duration: 260, ease: 'Back.easeOut' }); h.master.say('k.' + this.t.k, true, 1500); } this.lift(); return; }
    if (y < Y0 && h.master.hit(x, y)) { if (h.wish?.chalk && !this.t.chalk) { this.drawChalk(); h.master.say('m.chalk', true); } else h.master.say('m.tap', true); h.master.brow = 1; return; }
    if (y > Y0 && y < Y0 + 542) this.lift();
  }
  private pick(xs: number[], x: number): number { let b = -1, d = 60; xs.forEach((q, i) => { if (Math.abs(q - x) < d) { d = Math.abs(q - x); b = i; } }); return b; }
  private salt(i: number): void { const c = this.cs[i], n = this.h.tt('salt.' + c), t = this.add(this.h.s.add.text(Phaser.Math.Clamp(this.jarX[i], 130, W - 130), Y0 + 534, n, { fontFamily: FONT_UI, fontSize: '25px', fontStyle: 'bold', color: '#fff1d6', stroke: '#1a0c24', strokeThickness: 6 }).setOrigin(0.5).setDepth(300)); this.tween({ targets: t, y: t.y - 16, alpha: { from: 1, to: 0 }, delay: 700, duration: 500, onComplete: () => t.destroy() }); }
  private lift(): void { this.pouring = true; this.group++; this.t.undo.push(this.group); if (this.t.undo.length > 40) this.t.undo.shift(); this.acc = 99; this.scoop.setVisible(this.tool === 'scoop'); this.shine.setVisible(this.tool === 'scoop').setTint(SALTS[this.t.c]).setScale(1.5).setAlpha(0.55); this.hand(); }
  private hand(): void { const x = this.fx, y = this.fy - LIFT; this.scoop.setPosition(x, y).setAngle(Phaser.Math.Clamp(this.vx * 0.012, -14, 14)); this.shine.setPosition(x, y); if (this.tool === 'broom') this.broom.setPosition(x, y + 6).setDepth(290); const S = this.spots(x - CX, y - CY), on = this.pouring && Math.hypot(x - CX, y - CY) < LIM + 30; while (this.dots.length < 12) this.dots.push(this.img(0, 0, 'glow', 279).setBlendMode(ADD).setVisible(false)); this.dots.forEach((d, i) => { const p = S[i]; d.setVisible(!!p && on); if (p) d.setPosition(CX + p[0], CY + p[1]).setTint(this.tool === 'broom' ? 0x8090c0 : SALTS[this.t.c]).setScale(0.52).setAlpha(0.6); }); }
   move(x: number, sy: number): void { this.fx = x; this.fy = sy + BENCH; }
  up(): void { this.held = this.pouring = false; this.scoop.setVisible(false); this.shine.setVisible(false); this.dots.forEach((d) => d.setVisible(false)); this.broom.setPosition(62, Y0 + 478).setDepth(264); }
  update(dt: number): void {
    this.tick -= dt; this.idle += dt; if (this.idle > 14) { this.idle = 0; this.h.master.say('m.idle'); }
    if (this.held) { const k = 1 - Math.exp(-dt * 26); this.vx = ((this.fx - this.px) * k) / dt; this.vy = ((this.fy - this.py) * k) / dt; const nx = this.px + (this.fx - this.px) * k, ny = this.py + (this.fy - this.py) * k; if (this.pouring) { const L = Math.hypot(nx - this.px, ny - this.py), step = this.tool === 'broom' ? 12 : DIST * 1.02; let d = step - this.acc; if (this.acc >= 90) d = 0; for (; d <= L; d += step) { const u = L ? d / L : 0, x = this.px + (nx - this.px) * u - CX, y = this.py + (ny - this.py) * u - LIFT - CY; if (this.tool === 'broom') this.sweep(x, y); else this.pour(x, y);  } this.acc = L - d + step; if (Math.abs(this.vx) + Math.abs(this.vy) > 260 && Math.hypot(nx - CX, ny - LIFT - CY) < LIM && (this.busy -= dt) < 0) { this.busy = 0.16; this.h.snd('fw.bran', 0.25, 0.9 + Math.random() * 0.3); } } this.px = nx; this.py = ny; if (this.pouring) { const ox = this.fx, oy = this.fy; this.fx = nx; this.fy = ny; this.hand(); this.fx = ox; this.fy = oy; } }
    if (this.awake > 0 || this.pouring) { this.awake -= dt; this.relax(dt); for (const q of this.balls) this.place(q); }
    // the colours near your fingers wake up a little
    if (this.pouring && pic.level < 2) { const x = this.px - CX, y = this.py - LIFT - CY; for (const q of this.balls) { const d = Math.hypot(q.x - x, q.y - y), a = d < 90 ? 1 - d / 90 : 0; q.im.setScale(q.im.scaleX * (1 + a * 0.12)); } }
  }
  pellets(): Pellet[] { return this.balls.map((q) => ({ x: Phaser.Math.Clamp((q.x / LIM) * 100, -100, 100), y: Phaser.Math.Clamp((q.y / LIM) * 100, -100, 100), c: q.c, k: q.k, c2: q.c2 })); }
  private fire(): void { if (this.gone) return; const h = this.h; if (this.balls.length < 1) { h.master.say('m.empty', true); return; } this.gone = true; this.t.ps = this.pellets(); h.hint(''); h.snd('fw.paper', 1); this.scoop.setVisible(false); const g = this.add(h.s.add.graphics().setDepth(320)); g.fillStyle(0xd8a870, 1).fillCircle(0, 0, SHELL.R - 6).lineStyle(7, 0xa8703c, 1); for (let i = 0; i < 6; i++) g.beginPath().arc(0, 0, SHELL.R - 24 - i * 34, i, i + 4.4).strokePath(); g.fillStyle(0xc8322e, 1).fillRect(-SHELL.R + 6, -13, SHELL.R * 2 - 12, 26).fillRect(-13, -SHELL.R + 6, 26, SHELL.R * 2 - 12).fillStyle(0xf0b44a, 1).fillCircle(0, 0, 34); g.setPosition(CX, CY).setScale(0, 1); this.tween({ targets: g, scaleX: 1, duration: 260, ease: 'Cubic.easeOut', onComplete: () => { this.h.snd('fw.pellet', 1, 0.6); this.tween({ targets: g, scale: 0.16, x: 604, y: Y0 - 80, angle: 200, duration: 480, ease: 'Cubic.easeIn' }); this.after(300, () => h.go('test')); } }); }
}
export const design = (ps: Pellet[], w: 1 | 2 | 3, id: number): Design => ({ id, p: pack(ps), w, f: read(ps, w).f, st: 1 });
export const crooked = (d: Design): boolean => { const p = unpack(d.p); return p.length >= 6 && d.f === 'scribble' && !balance(p); };
