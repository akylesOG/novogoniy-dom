import Phaser from 'phaser';
import { quality } from '../../core/quality';
import { bakeM, mix, rnd, type Mountain } from '../../mountain';
import { LIGHT } from './gems';
import { MAX_SEGS, type Seg } from './optics';

/** THE RAY as it is seen: a wide breath of light, a coloured body, a white-hot thread, dust that sparkles inside, and a living caustic where it lands. All pooled. */
const ADD = Phaser.BlendModes.ADD;
interface Beam { wide: Phaser.GameObjects.Image; body: Phaser.GameObjects.Image; core: Phaser.GameObjects.Image; wave: Phaser.GameObjects.Image }
interface Mote { im: Phaser.GameObjects.Image; seg: number; k: number; o: number; v: number; p: number; s: number }
export function bakeLight(M: Mountain, s: Phaser.Scene): void {
  M.job(() => { bakeM(M, s, 'beam', 16, 64, (c) => { for (let y = 0; y < 64; y++) { const d = (y - 31.5) / 32, a = Math.exp(-d * d * 7.5) * (1 - d * d); c.fillStyle = `rgba(255,255,255,${Math.max(0, a)})`; c.fillRect(0, y, 16, 1); } }); });
  M.job(() => { bakeM(M, s, 'wave', 256, 64, (c) => { const r = rnd(3); for (let i = 0; i < 26; i++) { const x = 30 + r() * 196, w = 26 + r() * 70, y = 10 + r() * 44, a = (1 - Math.abs(x - 128) / 128) * (0.12 + r() * 0.26), g = c.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(x - w, y, w * 2, 1 + r() * 2.6); } }); });
  // the net of light at the bottom of moving water
  for (const n of [0, 1]) M.job(() => { bakeM(M, s, 'net' + n, 160, 160, (c) => { const S = 160, im = c.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let px = (x / S) * 6.283 * 1.6 - 250, py = (y / S) * 6.283 * 1.6 - 250, ix = px, iy = py, q = 1; for (let i = 0; i < 4; i++) { const t = (n * 1.7 + 2.3) * (1 - 3.5 / (i + 1)); [ix, iy] = [px + Math.cos(t - ix) + Math.sin(t + iy), py + Math.sin(t - iy) + Math.cos(t + ix)]; q += 1 / Math.hypot(px / (Math.sin(ix + t) / 0.005), py / (Math.cos(iy + t) / 0.005)); } q = 1.17 - Math.pow(q / 4, 1.4); const d = Math.hypot(x - 80, y - 80) / 80, a = Math.min(1, Math.pow(Math.abs(q), 8) * 1.3 + 0.1) * Math.pow(Math.max(0, 1 - d), 0.9); const k = (y * S + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = 255; im.data[k + 3] = a * 255; } c.putImageData(im, 0, 0); }); });
}
export class Light {
  private beams: Beam[] = []; private motes: Mote[] = []; private spots: { a: Phaser.GameObjects.Image; b: Phaser.GameObjects.Image; g: Phaser.GameObjects.Image }[] = []; private n = 0;
  /** 0…1 how strongly the sun shines; the gust of light when somebody wakes */ power = 1; flash = 0;
  constructor(s: Phaser.Scene, M: Mountain, public oy: number) {
    const im = (k: string, d: number) => s.add.image(0, 0, k).setOrigin(0, 0.5).setBlendMode(ADD).setDepth(d).setVisible(false), beam = M.key('beam'), wave = M.key('wave');
    for (let i = 0; i < MAX_SEGS; i++) this.beams.push({ wide: im(beam, 30), body: im(beam, 31), core: im(beam, 32), wave: im(wave, 31) }); for (let i = 0; i < 14; i++) this.spots.push({ g: im('glow', 19).setOrigin(0.5), a: im(M.key('net0'), 20).setOrigin(0.5), b: im(M.key('net1'), 20).setOrigin(0.5) });
    for (let i = 0; i < [84, 48, 18][quality.level]; i++) this.motes.push({ im: s.add.image(0, 0, i % 5 ? 'dot' : 'spark').setBlendMode(ADD).setDepth(33).setVisible(false), seg: -1, k: 0, o: 0, v: 0, p: Math.random() * 6.3, s: 0 });
  }
  draw(segs: Seg[], t: number, dt: number): void {
    const P = this.power, F = 1 + this.flash * 0.9; this.flash = Math.max(0, this.flash - dt * 1.3); let sp = 0; const lv = quality.level;
    for (let i = 0; i < this.beams.length; i++) {
      const b = this.beams[i], q = segs[i]; if (!q || P < 0.02) { if (i < this.n) for (const im of [b.wide, b.body, b.core, b.wave]) im.setVisible(false); continue; }
      const dx = q.x1 - q.x0, dy = q.y1 - q.y0, L = Math.hypot(dx, dy) + 2, a = Math.atan2(dy, dx), c = LIGHT[q.m], y = q.y0 + this.oy, k = (q.soft ? 0.5 : 1) * P, br = 1 + 0.05 * Math.sin(t * 2.3 + i * 1.7), w = q.soft ? 1.7 : q.hot ? 0.72 : 1;
      b.wide.setVisible(lv < 2 || i < 8).setPosition(q.x0, y).setRotation(a).setDisplaySize(L, 150 * w * br * F).setTint(q.hot ? mix(c, 0xffa040, 0.5) : c).setAlpha(0.2 * k); b.body.setVisible(true).setPosition(q.x0, y).setRotation(a).setDisplaySize(L, 40 * w * br * F).setTint(c).setAlpha(0.72 * k);
      b.core.setVisible(!q.soft).setPosition(q.x0, y).setRotation(a).setDisplaySize(L, (q.hot ? 15 : 11) * F).setTint(mix(c, 0xffffff, q.m === 7 ? 0.8 : 0.55)).setAlpha(0.95 * k);
      // a slow shimmer that runs with the light
      const u = (t * 0.32 + i * 0.37) % 1, wl = Math.min(L, 260), at = u * (L - wl); b.wave.setVisible(lv < 2).setPosition(q.x0 + (dx / L) * at, y + (dy / L) * at).setRotation(a).setDisplaySize(wl, 74 * w).setTint(mix(c, 0xffffff, 0.4)).setAlpha(Math.sin(u * Math.PI) * 0.6 * k);
      if (q.end !== 'gem' && sp < this.spots.length && (q.end !== 'goal' || !q.soft)) { const o = this.spots[sp++], X = q.x1, Y = q.y1 + this.oy, z = q.end === 'goal' ? 0.55 : q.hot ? 0.7 : 1, al = k * (q.end === 'goal' ? 0.35 : 0.85); o.g.setVisible(true).setPosition(X, Y).setTint(c).setScale(3.4 * z).setAlpha(0.55 * k); o.a.setVisible(true).setPosition(X, Y).setTint(mix(c, 0xffffff, 0.35)).setScale(1.7 * z, 1.45 * z).setRotation(t * 0.21 + i).setAlpha(al); o.b.setVisible(lv < 2).setPosition(X, Y).setTint(c).setScale(1.95 * z, 1.7 * z).setRotation(-t * 0.27 + i * 2).setAlpha(al * 0.8); }
    }
    for (let i = sp; i < this.spots.length; i++) { const o = this.spots[i]; if (o.g.visible) { o.g.setVisible(false); o.a.setVisible(false); o.b.setVisible(false); } } this.n = Math.min(segs.length, this.beams.length);
    for (const m of this.motes) { m.k += dt * m.v; if (m.seg < 0 || m.k > 1 || m.seg >= segs.length) { m.seg = segs.length ? Math.floor(Math.random() * Math.min(segs.length, MAX_SEGS)) : -1; m.k = 0; m.o = (Math.random() - 0.5) * 46; m.v = 0.18 + Math.random() * 0.3; m.s = 0.1 + Math.random() * 0.2; m.p = Math.random(); if (m.seg < 0) { m.im.setVisible(false); continue; } } const q = segs[m.seg], L = Math.hypot(q.x1 - q.x0, q.y1 - q.y0) || 1, nx = -(q.y1 - q.y0) / L, ny = (q.x1 - q.x0) / L, o = m.o + Math.sin(t * 0.9 + m.p * 9) * 9, f = Math.sin(m.k * Math.PI) * (0.55 + 0.45 * Math.sin(t * 6 + m.p * 40)) * (1 - Math.abs(o) / 40); m.im.setVisible(f > 0.02).setPosition(q.x0 + (q.x1 - q.x0) * m.p + nx * o, q.y0 + (q.y1 - q.y0) * m.p + ny * o + this.oy + m.k * 14).setTint(mix(LIGHT[q.m], 0xffffff, 0.6)).setAlpha(Math.max(0, f) * P).setScale(m.s); }
  }
}
