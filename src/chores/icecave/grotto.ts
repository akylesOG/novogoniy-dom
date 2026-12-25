import Phaser from 'phaser';
import { store } from '../../core/save';
import { H, W } from '../../core/style';
import { bakeM, clamp, iceLabel, mix, paintGift, type Mountain } from '../../mountain';
import { makeBeing, type Being } from './beings';
import { gemsOf, readSave } from './data';
import { GemView, LIGHT, paintGem } from './gems';
import type { HallHost } from './hall';
import { Light } from './light';
import { aim, gem, outA, trace, type Gem, type GemKind, type World } from './optics';
import { HALL_IDS, MOODS, SNOW, type Place } from './place';
import { dist, type Sleeper, type SleeperKind } from './rooms';
import { buzz, sound } from './sound';

/** My grotto: no tasks. Crystals to move and turn, five moods of the walls, flowers that open to whatever falls on them, and those already woken, who come to look. */
const ADD = Phaser.BlendModes.ADD, MAX = 9;
export class Grotto {
  w: World; views: GemView[] = []; btn: Record<string, [number, number]> = {}; sel: Gem | null = null; state = 'play'; mood = 0; private light: Light; private s: Phaser.Scene; private M: Mountain; private guests: Being[] = []; private handle: Phaser.GameObjects.Image; private grab: 'move' | 'turn' | 'sun' | null = null; private off = [0, 0]; private n = 0; private audioT = 0; private saveT = 0; private dirty = false; private wash: Phaser.GameObjects.Image; private sun: Phaser.GameObjects.Image; private cur = 0; private want: number | null = null; private lit = new Set<string>(); private bin: Phaser.GameObjects.Image; private kinds: GemKind[];
  constructor(p: Place, private host: HallHost, scene: Phaser.Scene, all: boolean) {
    const s = (this.s = scene), M = (this.M = p.M), sv = readSave(store.chore('icecave').state), rows = host.rows; this.kinds = all ? ['mirror', 'wedge', 'drop', 'prism', 'heart'] : gemsOf(sv); this.w = { src: { x: sv.grotto?.src ?? 360, y: -40, a: Math.PI / 2 }, gems: [], masses: [], goals: [], box: [6, 60, 714, SNOW - 30], turn: 1, segs: [] }; this.mood = sv.grotto?.mood ?? 0;
    this.wash = s.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setDepth(3).setAlpha(0.3).setBlendMode(ADD); this.light = new Light(s, M, 0); this.handle = s.add.image(0, 0, 'glow').setBlendMode(ADD).setDepth(75).setScale(1.1).setVisible(false); this.sun = s.add.image(this.w.src.x, rows.top + 104, 'glow').setBlendMode(ADD).setTint(0xffd890).setDepth(36).setScale(2);
    const start = sv.grotto?.gems.length ? sv.grotto.gems : [{ k: 'mirror' as GemKind, x: 360, y: 0.5, a: 0.5, fog: 0 }, ...(this.kinds.includes('prism') ? [{ k: 'prism' as GemKind, x: 600, y: 0.32, a: 2.2, fog: 0 }] : [])]; start.forEach((g) => this.add(g.k, g.x, g.y * H, g.a, g.fog));
    // whoever is awake lives here: up to four, others next time
    const pool: SleeperKind[] = [...Object.keys(sv.woke).filter((k) => !['organ', 'icefall', 'star', 'pipe', 'flower'].includes(k))] as SleeperKind[], who = pool.sort(() => Math.random() - 0.5).slice(0, 3); const mk = (k: SleeperKind, x: number, y: number, want = 0): Being => { const q: Sleeper = { id: k + x, k, x, y, r: 50, want, shy: false, gift: [], p: want ? 0 : 1, near: 0, no: '', m: 0, bright: false, soft: false, hot: false }; const b = makeBeing(s, M, q, 0, p.mood, { spill: (a, c, col, n) => this.spill(a, c, col, n), steam: () => undefined }); this.guests.push(b); return b; };
    who.forEach((k, i) => mk(k, [120, 610, 480][i], k === 'bat' || k === 'dragonfly' ? H * (0.3 + i * 0.1) : SNOW - 118).wake()); [2, 5, 3, 6].forEach((c, i) => mk('flower', [240, 380, 660, 60][i], SNOW - (i > 1 ? 250 : 156), c));
    // the shelf
    const by = rows.bottom - 58, n = this.kinds.length; s.add.graphics().fillStyle(0x0a1a48, 0.62).fillRoundedRect(24, by - 54, W - 48, 108, 38).lineStyle(2, 0x9fdcff, 0.5).strokeRoundedRect(24, by - 54, W - 48, 108, 38).setDepth(1500); this.kinds.forEach((k, i) => { const x = 82 + i * 98; s.add.image(x, by, bakeM(M, s, 'tray.' + k, 100, 100, (c) => paintGem(c, k, 50, 50, 0.56), 1.3)).setScale(0.86 / 1.3 * 1.05).setDepth(1501); s.add.zone(x, by, 96, 104).setDepth(1502).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.take(k)); this.btn['t.' + k] = [x, by]; }); void n;
    const mx = W - 78; const mb = s.add.image(mx, by, bakeM(M, s, 'moodb', 90, 90, (c) => { HALL_IDS.forEach((h, i) => { c.fillStyle = '#' + MOODS[h].air.toString(16).padStart(6, '0'); c.beginPath(); c.moveTo(45, 45); c.arc(45, 45, 34, (i / 5) * 6.283, ((i + 1) / 5) * 6.283); c.fill(); }); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(45, 45, 34, 0, 6.3); c.stroke(); })).setDepth(1501); s.add.zone(mx, by, 100, 104).setDepth(1502).setInteractive({ useHandCursor: true }).on('pointerdown', () => { this.mood = (this.mood + 1) % 5; this.dirty = true; sound.pearl(); s.tweens.add({ targets: mb, angle: '+=72', duration: 380, ease: 'Back.easeOut' }); }); this.btn.mood = [mx, by]; this.bin = s.add.image(W / 2, by - 104, bakeM(M, s, 'bin', 80, 80, (c) => paintGift(c, M.P, 40, 72, 56, 44, 0x3a6ac8, 0xd8f0ff))).setDepth(1503).setAlpha(0); void iceLabel;
    s.input.on('pointerdown', (q: Phaser.Input.Pointer) => this.press(q.x, q.y)); s.input.on('pointermove', (q: Phaser.Input.Pointer) => { if (q.isDown) this.move(q.x, q.y); }); const up = (q: Phaser.Input.Pointer) => this.up(q.x, q.y); s.input.on('pointerup', up); s.input.on('pointerupoutside', up); s.events.once('shutdown', () => { if (this.dirty) this.save(); });
  }
  get binY(): number { return this.host.rows.bottom - 58; }
  private spill(_x: number, _y: number, _c: number, _n?: number): void { /* the room is full of light already */ }
  private add(k: GemKind, x: number, y: number, a = 0, fog = 0): Gem { const g = gem('g' + this.n++, k, x, y, a); g.fog = g.fogTo = fog; this.w.gems.push(g); const v = new GemView(this.s, this.M, g, 0); v.pop = 0.8; this.views.push(v); return g; }
  private take(k: GemKind): void { if (this.w.gems.length >= MAX) { this.host.hint(this.host.tt('g.full')); return; } const g = this.add(k, this.s.input.activePointer.x, this.s.input.activePointer.y - 70, k === 'mirror' ? -0.8 : 1.2); this.sel = g; this.grab = 'move'; this.off = [0, -76]; buzz(8); sound.touch(3); this.dirty = true; }
  private at(): [number, number] { const g = this.sel!, a = outA(g); return [g.x + Math.cos(a) * 118, g.y + Math.sin(a) * 118]; }
  private press(x: number, y: number): void {
    if (this.grab || y > this.binY - 50) return; if (this.sel && this.sel.k !== 'drop') { const [a, b] = this.at(); if (Math.hypot(a - x, b - y) < 58) { this.grab = 'turn'; this.cur = outA(this.sel); return; } }
    const g = this.w.gems.map((q) => ({ q, d: Math.hypot(q.x - x, q.y - y) })).sort((a, b) => a.d - b.d)[0]; if (g && g.d < 78) { this.sel = g.q; this.grab = 'move'; this.off = [g.q.x - x, g.q.y - y]; this.views.find((v) => v.g === g.q)!.pop = 0.5; sound.tick(6); buzz(6); return; }
    if (y < this.host.rows.top + 170 && Math.abs(x - this.w.src.x) < 90) { this.grab = 'sun'; return; } const b = this.guests.find((q) => Math.hypot(q.s.x - x, q.s.y - y) < 70); if (b) b.poke(); else this.sel = null;
  }
  private move(x: number, y: number): void { if (this.grab === 'sun') { this.w.src.x = clamp(x, 90, 640); this.dirty = true; return; } const g = this.sel; if (!g || !this.grab) return; this.dirty = true; if (this.grab === 'move') { g.x = clamp(x + this.off[0], 60, 660); g.y = clamp(y + this.off[1], this.host.rows.top + 150, H); } else this.want = Math.atan2(y - g.y, x - g.x); }
  private up(_x: number, y: number): void { const g = this.sel; if (this.grab === 'move' && g) { if (y > this.binY - 60 && g.y > this.binY - 190) { const i = this.w.gems.indexOf(g); this.w.gems.splice(i, 1); this.views.splice(i, 1)[0].destroy(); this.sel = null; sound.crack(); } else g.y = Math.min(g.y, this.binY - 130); } this.grab = null; }
  private save(): void { this.dirty = false; const s = readSave(store.chore('icecave').state); s.grotto = { src: this.w.src.x, mood: this.mood, gems: this.w.gems.map((g) => ({ k: g.k, x: Math.round(g.x), y: +(g.y / H).toFixed(4), a: +g.a.toFixed(3), fog: g.fogTo })) }; store.setChoreState('icecave', s); }
  start(): void { this.host.hint(this.host.tt('g.hint')); this.s.time.delayedCall(6000, () => this.host.hint('')); }
  update(t: number, dt: number): void {
    const w = this.w; if (this.want !== null && this.sel) { const d = Math.atan2(Math.sin(this.want - this.cur), Math.cos(this.want - this.cur)); this.cur += d * Math.min(1, dt * 11); aim(this.sel, this.cur); if (Math.abs(d) < 0.003 && this.grab !== 'turn') this.want = null; if (Math.abs(d) > 0.05 && Math.random() < dt * 9) sound.tick(Math.round(((Math.sin(this.cur) + 1) / 2) * 13), 0, 0.4); }
    trace(w); const m = MOODS[HALL_IDS[this.mood]]; this.wash.setTint(mix(this.wash.tintTopLeft, mix(m.mid, m.deep, 0.35), 0.08)); this.sun.setPosition(w.src.x, this.host.rows.top + 104).setScale(2.2 + Math.sin(t * 2) * 0.2); for (const v of this.views) { v.x = v.g.x; v.y = v.g.y; v.held += ((v.g === this.sel ? 1 : 0) - v.held) * Math.min(1, dt * 8); v.tick(t, dt); }
    this.light.draw(w.segs, t, dt); for (const b of this.guests) { const q = b.s; if (q.want) { let near = 0, col = 0; for (const g of w.segs) { const d = dist(q.x, q.y, g); if (d < 60) { near = 1; col |= g.m; } } q.p = clamp(q.p + (near ? dt : -dt * 0.4)); q.m = col; } b.tick(t, dt); }
    for (const g of w.gems) if (g.lit && !this.lit.has(g.id)) { this.lit.add(g.id); sound.touch(this.lit.size); } else if (!g.lit) this.lit.delete(g.id);
    const g = this.sel; this.handle.setVisible(!!g && g.k !== 'drop'); if (g && g.k !== 'drop') { const [x, y] = this.at(); this.handle.setPosition(x, y).setTint(LIGHT[g.m] || 0xbfe8ff).setScale(1.3 + Math.sin(t * 5) * 0.15); } this.bin.setAlpha(this.grab === 'move' && g && g.y > SNOW - 130 ? 1 : 0);
    if ((this.audioT -= dt) <= 0) { this.audioT = 0.1; sound.chord(w.gems.filter((q) => q.lit).slice(0, 5).map((_, i) => ({ deg: [0, 2, 4, 5, 7][i], v: 1 })), this.grab === 'turn' ? 1 : 0); } if (this.dirty && !this.grab && (this.saveT += dt) > 1.2) { this.saveT = 0; this.save(); }
  }
}
