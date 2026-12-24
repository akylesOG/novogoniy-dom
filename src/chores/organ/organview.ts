import Phaser from 'phaser';
import { LOOK_TEX } from '../../core/look';
import { quality } from '../../core/quality';
import { H, W } from '../../core/style';
import { clamp, lerp, mix, type Fair } from '../../fair';
import { COL, DW, PIPE_H, T, X0, colX } from './art';
import type { Machine } from './machine';
import { KEYS, MEL0, MELS, type Pin } from './music';
import type { Stops } from './voice';

/** THE OPEN BACK OF THE ORGAN: lid, pipes, keys and the drum. Everything hangs from `lidY` and `R`, so it can rise and grow for work on the pins. */
const ST = (10 * Math.PI) / 180, AK = 1.06; // one step on the drum, and where the keys touch it
const im = (s: Phaser.Scene, x: number, y: number, k: string, d: number, f?: string) => s.add.image(x, y, T(k), f).setDepth(d);
const ADD = Phaser.BlendModes.ADD;
export interface Hit { s: number; k: number }
export class OrganView {
  /** 0 = in the square, 1 = open for work */
  open = 0; private to = 0; lidY = 0; pipeY = 0; keyY = 0; cy = 0; R = 0; private short: number;
  private chamber; private case; private lid; private body; private shade; private pipes: Phaser.GameObjects.Image[] = []; private keys: Phaser.GameObjects.Image[] = []; private glows: Phaser.GameObjects.Image[] = []; private bells: Phaser.GameObjects.Image[] = []; private viola; private piccolo; private bulbs;
  private rows: Phaser.GameObjects.Image[] = []; private heads: Phaser.GameObjects.Image[] = []; private bars: Phaser.GameObjects.Image[] = []; private puffs; private lift = new Float32Array(KEYS); private ring = new Float32Array(MELS); private speak = new Float32Array(KEYS); private rank = { viola: 0, piccolo: 0, bells: 0 }; private plugs = new Map<number, Phaser.GameObjects.Image>();
  /** pins shrink away and grow back when a drum is changed */
  show = 1; ghost: { s: number; k: number; l: number; warm: number } | null = null; asked: { pin: Pin; ok: boolean }[] | null = null; held: Pin | null = null; lights = false; stuck = -1; private t = 0;
  constructor(private scene: Phaser.Scene, private F: Fair, private m: Machine, readonly lidPlay: number, private lidWork: number, private panelTop: number) {
    const s = scene; this.short = clamp((H - 1207) / 354); this.case = im(s, 0, 0, 'case', 100).setOrigin(0).setDisplaySize(W, H); this.chamber = im(s, X0 - 4, 0, 'chamber', 101).setOrigin(0).setDisplaySize(DW + 8, PIPE_H + 50);
    this.viola = im(s, X0, 0, 'rank.viola', 102).setOrigin(0, 1).setDisplaySize(DW, PIPE_H); this.piccolo = im(s, X0, 0, 'rank.piccolo', 106).setOrigin(0, 1);
    for (let k = 0; k < KEYS; k++) { this.glows.push(s.add.image(colX(k), 0, LOOK_TEX.bloom).setDisplaySize(96, 150).setTint(k ? 0xffc060 : 0xff8a60).setBlendMode(ADD).setAlpha(0).setDepth(104)); this.pipes.push(im(s, colX(k), 0, 'pipes', 105, `p${k}`).setOrigin(0.5, 1).setScale(1 / 1.25)); this.keys.push(im(s, colX(k), 0, 'key', 130).setOrigin(0.5, 0.05).setScale(1 / 1.3)); }
    for (let i = 0; i < MELS; i++) this.bells.push(im(s, colX(MEL0 + i), 0, 'bell', 107).setOrigin(0.5, 0.05).setScale(0.78 / 1.4 + 0.1).setVisible(false));
    this.body = im(s, W / 2, 0, 'drum', 110).setDisplaySize(DW + 40, 100); this.shade = im(s, W / 2, 0, 'shade', 122).setDisplaySize(DW + 40, 100);
    for (let i = 0; i < 22; i++) this.rows.push(s.add.image(W / 2, 0, 'px').setDisplaySize(DW, 2).setDepth(112).setTint(0x5a2c1c).setVisible(false));
    for (let i = 0; i < 90; i++) { this.bars.push(im(s, 0, 0, 'staple', 114).setVisible(false)); this.heads.push(im(s, 0, 0, 'pin', 116).setVisible(false)); }
    this.lid = im(s, 0, 0, 'lid', 160).setOrigin(0); this.bulbs = im(s, 0, 0, 'bulbs', 161).setOrigin(0).setBlendMode(ADD).setVisible(false);
    this.puffs = s.add.particles(0, 0, 'bokeh', { speedY: { min: -70, max: -36 }, speedX: { min: -14, max: 14 }, scale: { start: 0.18, end: 0.7 }, alpha: { start: 0.34, end: 0 }, lifespan: 700, tint: 0xffe8c8, emitting: false }).setDepth(108); this.place();
  }
  work(on: boolean): void { this.to = on ? 1 : 0; }
  get moving(): boolean { return Math.abs(this.open - this.to) > 0.002; }
  private place(): void {
    const e = this.open * this.open * (3 - 2 * this.open), ph = lerp(96, PIPE_H, this.short); this.lidY = lerp(this.lidPlay, this.lidWork, e); this.pipeY = this.lidY + 48 + ph; this.keyY = this.pipeY + 4; const top = this.keyY + 46, bot = this.panelTop - 6; this.R = (bot - top) / 2; this.cy = (top + bot) / 2;
    this.lid.setY(this.lidY); this.bulbs.setY(this.lidY + 34); this.case.setY(this.lidY + 30); this.chamber.setY(this.pipeY - ph).setDisplaySize(DW + 8, ph + 50); this.body.setPosition(W / 2, this.cy).setDisplaySize(DW + 40, this.R * 2); this.shade.setPosition(W / 2, this.cy).setDisplaySize(DW + 40, this.R * 2);
    this.pipes.forEach((p, k) => p.setY(this.pipeY - (k ? 0 : 0)).setScale(0.8, (0.8 * ph) / PIPE_H));
  }
  /** where on the glass of the screen a step of the drum is; null = behind */
  yOf(d: number): number | null { const a = AK - d * ST; return Math.abs(a) > 1.5 ? null : this.cy - this.R * Math.sin(a); }
  /** the pin hole under a finger */
  hole(x: number, y: number): Hit | null { const k = Math.floor((x - X0) / COL), u = (this.cy - y) / this.R; if (Math.abs(u) > 0.97) return null; const d = (AK - Math.asin(u)) / ST; return { s: this.m.mod(this.m.pos + d), k: clamp(k, 0, KEYS - 1) }; }
  /** how far the drum turns when a finger drags its skin */
  drag(y: number, dy: number): number { const u = clamp((this.cy - y) / this.R, -0.9, 0.9); return -dy / (this.R * Math.sqrt(1 - u * u) * ST); }
  dist(s: number): number { const n = this.m.drum.n; let d = this.m.mod(s - this.m.pos); if (d > n - 5) d -= n; return d; }
  pipeAt(x: number, y: number): number { return y > this.lidY + 48 && y < this.keyY + 40 && x > X0 && x < X0 + DW ? Math.floor((x - X0) / COL) : -1; }

  speakNow(k: number, mel: boolean): void { this.speak[k] = 1; if (mel) this.ring[k - MEL0] = 1; if (quality.level < 2) this.puffs.emitParticleAt(colX(k), this.pipeY - (k < MEL0 ? 120 : 108 - (k - MEL0) * 7) * (this.pipes[k].scaleY / 0.8), 1); }
  plug(k: number, on: boolean): void { this.plugs.get(k)?.destroy(); this.plugs.delete(k); if (on) this.plugs.set(k, im(this.scene, colX(k), 0, 'snowplug', 109)); }

  update(dt: number, stops: Stops, wind: number): void {
    this.t += dt; if (this.moving) { this.open += Math.sign(this.to - this.open) * Math.min(Math.abs(this.to - this.open), dt / 0.45); this.place(); }
    const m = this.m, d = m.drum, k0 = 1 - Math.exp(-dt / 0.035), k1 = Math.exp(-dt / 0.16);
    for (const q of ['viola', 'piccolo', 'bells'] as const) this.rank[q] += ((stops[q] ? 1 : 0) - this.rank[q]) * (1 - Math.exp(-dt / 0.12));
    const ph = this.pipes[1].scaleY / 0.8; this.viola.setY(this.pipeY - 4).setScale(this.viola.scaleX, (1 / 0.9) * ph * (0.12 + 0.88 * this.rank.viola)).setVisible(this.rank.viola > 0.02); this.piccolo.setY(this.pipeY).setScale(1, this.rank.piccolo).setVisible(this.rank.piccolo > 0.02);
    const down = new Uint8Array(KEYS); for (const p of m.down) down[p.k] = 1; if (this.stuck >= 0) down[this.stuck] = 1;
    for (let k = 0; k < KEYS; k++) {
      this.lift[k] += (down[k] - this.lift[k]) * k0; this.speak[k] = down[k] ? Math.max(this.speak[k], wind) : this.speak[k] * k1; const v = this.speak[k] * (k ? Math.max(0.15, wind) : 1), jam = this.stuck === k ? Math.sin(this.t * 38) * 2.4 : 0;
      this.keys[k].setPosition(colX(k) + jam, this.keyY - this.lift[k] * 11).setTint(this.stuck === k ? 0xff9a80 : mix(0xe8d8d8, 0xffffff, this.lift[k])); this.glows[k].setY(this.pipeY - 60 * ph).setAlpha(v * 0.75); this.pipes[k].setX(colX(k) + (down[k] && wind > 0.2 && k ? Math.sin(this.t * 60 + k) * 0.6 : 0)).setTint(mix(0xc8b0b8, 0xffffff, clamp(0.35 + v))); if (k === 0) this.pipes[0].setScale(0.8 * (1 + this.speak[0] * 0.1), 0.8 * ph * (1 - this.speak[0] * 0.13));
    }
    this.bells.forEach((b, i) => { this.ring[i] *= Math.exp(-dt / 0.45); b.setVisible(this.rank.bells > 0.02).setY(this.lidY + 48 - 22 * (1 - this.rank.bells)).setAngle(this.ring[i] * 24 * Math.sin(this.t * 26)); });
    this.plugs.forEach((p, k) => p.setPosition(colX(k), this.pipeY - (120 - (k - MEL0) * 7.4) * ph));
    if (this.lights) this.bulbs.setVisible(true).setAlpha(0.55 + 0.45 * Math.max(0, Math.cos(m.beat * Math.PI * 2)) * clamp(wind * 2)); else this.bulbs.setVisible(false);
    // lines across the drum: they carry the eye round it
    const base = Math.floor(m.pos) - 4; this.rows.forEach((r, i) => { const s = base + i, y = this.yOf(s - 0.02 - m.pos); if (y === null) { r.setVisible(false); return; } const q = m.mod(s), bar = q % d.bar === 0, beat = q % 2 === 0, c = Math.sqrt(Math.max(0, 1 - ((this.cy - y) / this.R) ** 2)); r.setVisible(true).setY(y).setDisplaySize(DW, (bar ? 4 : 1.6) * (0.3 + c * 0.7)).setAlpha((q === 0 ? 0.95 : bar ? 0.62 : beat ? 0.26 : 0.1)).setTint(q === 0 ? 0xb01c2c : 0x5a2c1c); });
    // pins
    let n = 0, w = 0; const big = 1 + (this.R - 170) / 520, put = (s: number, k: number, l: number, key: string, tint: number, lit: number, scale = 1, alpha = 1) => {
      const a = this.dist(s), y0 = this.yOf(a), hd = this.heads[n]; if (!hd) return;
      if (l > 1.2) { const e = Math.min(a + l - 0.45, (AK + 1.5) / ST - 0.05), b = Math.max(a, (AK - 1.5) / ST + 0.05), ya = this.yOf(b), yb = this.yOf(e), br = this.bars[w]; if (br && ya !== null && yb !== null && e > b) { w++; br.setTexture(T('staple')).setVisible(true).setPosition(colX(k), (ya + yb) / 2).setDisplaySize(20 * 0.8 * big * this.show * scale, Math.max(2, yb - ya)).setTint(tint).setAlpha(alpha); } }
      if (y0 === null) return; n++; const c = Math.sqrt(Math.max(0, 1 - ((this.cy - y0) / this.R) ** 2)), z = (big * 0.82 * this.show * scale * (1 + lit * 0.25)) / 1.6; hd.setTexture(T(key)).setVisible(true).setPosition(colX(k), y0).setScale(z, z * (0.35 + 0.65 * c)).setTint(tint).setAlpha(alpha).setDepth(116 + (lit ? 1 : 0)); };
    if (this.show > 0.02) for (const p of d.pins) { if (p === this.held) continue; const on = m.down.has(p), q = this.asked?.find((v) => v.pin === p); put(p.s, p.k, p.l, q ? (q.ok ? 'pin' : 'pin.ask') : p.k === 0 ? 'pin.drum' : p.k < MEL0 ? 'pin.bass' : 'pin', on ? 0xffffff : 0xf2e4dc, on ? 1 : 0, q ? 1.25 + (q.ok ? 0 : 0.1 * Math.sin(this.t * 5)) : 1, this.asked && !q ? 0.3 : 1); }
    if (this.ghost) put(this.ghost.s, this.ghost.k, this.ghost.l, 'pin', 0xffffff, 1, 1.35);
    for (let i = n; i < this.heads.length; i++) if (this.heads[i].visible) this.heads[i].setVisible(false); for (let i = w; i < this.bars.length; i++) if (this.bars[i].visible) this.bars[i].setVisible(false);
  }
  get fair(): Fair { return this.F; }
}
