import Phaser from 'phaser';
import { lacquerButton, lacquerLabel, lacquerPanel } from '../../fair';
import { FONT_TITLE, FONT_UI, H, W } from '../../core/style';
import { BENCH, GY, T } from './art';
import { CAB, visitors, type Order } from './data';
import { fit } from './finish';
import { fullName } from './i18n';
import { Lathe } from './lathe';
import { restore, type Orn } from './orn';
import { ADD, near, NORMAL, Stage, type Host } from './stage';

const words = (h: Host, x: number, y: number, t: string, z: number, o: { col?: string; wrap?: number; title?: boolean } = {}): Phaser.GameObjects.Text => h.s.add.text(x, y, t, { fontFamily: o.title ? FONT_TITLE : FONT_UI, fontSize: `${z}px`, fontStyle: o.title ? 'normal' : 'bold', color: o.col ?? '#fff1d6', align: 'center', wordWrap: { width: o.wrap ?? 600 }, padding: { x: 8, y: 6 }, shadow: { offsetX: 0, offsetY: 2, color: 'rgba(16,6,30,0.6)', blur: 6, fill: true } }).setOrigin(0.5);

/** Small pictures of finished ornaments: drawn once by the same lathe, one per frame. */
export class Thumbs {
  private l: Lathe | null = null; private wait: Orn[] = []; keys = new Map<number, string>();
  constructor(private s: Phaser.Scene) {}
  ask(o: Orn[]): void { for (const q of o) if (!this.keys.has(q.id) && !this.wait.includes(q)) this.wait.push(q); }
  tick(): void { const o = this.wait.shift(); if (!o) return; this.l ??= new Lathe(this.s, 0, 0); const l = this.l, k = `glass.th.${o.id}`; l.go.setVisible(false); restore(l, o); l.zoom = fit(l.body, 410, 470); l.spin = 0.5; l.flush(); const w = Math.round(460 * 0.5), hh = Math.round(620 * 0.5), d = this.s.textures.addDynamicTexture(k, w, hh); if (!d) return; l.go.setVisible(true).setScale(0.5).setPosition(w / 2, 12); d.clear().draw(l.go).render(); l.go.setVisible(false); this.keys.set(o.id, k); }
  get busy(): boolean { return this.wait.length > 0; }
  drop(id: number): void { const k = this.keys.get(id); if (k) { this.s.textures.remove(k); this.keys.delete(id); } }
  free(): void { for (const k of this.keys.values()) this.s.textures.remove(k); this.keys.clear(); this.l = null; this.wait = []; }
}

/** While you work the customer waits in the corner; a tap repeats the wish. */
export function wishChip(h: Host, st: Stage, o: Order): void {
  const s = h.s, x = W - 70, y = h.rows.top + 38, r = 46, c = st.add(s.add.image(x, y, h.art.face(o.who, r)).setScale(0.5).setDepth(1380)); h.pos.wish = [x, y];
  const tx = s.add.text(0, 0, h.tt(`o.${o.id}.ask`), { fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: '#4a1a28', align: 'center', wordWrap: { width: 500 } }).setOrigin(0.5), w = tx.width + 44, hh = tx.height + 34, g = s.add.graphics().fillStyle(0xfff3dc, 1).fillRoundedRect(-w / 2, -hh / 2, w, hh, 22).fillTriangle(w / 2 - 66, -hh / 2 + 1, w / 2 - 38, -hh / 2 + 1, w / 2 - 50, -hh / 2 - 18), b = st.add(s.add.container(W - 20 - w / 2, y + r + 84 + hh / 2, [g, tx]).setDepth(1380).setBlendMode(NORMAL).setVisible(false)); let n = 0;
  st.add(s.add.zone(x, y, 104, 104).setDepth(1381).setInteractive()).on('pointerdown', () => { const k = ++n; h.snd('gl.dab', 0.7); st.tween({ targets: c, scale: { from: 0.57, to: 0.5 }, duration: 240 }); b.setVisible(!b.visible); st.after(4500, () => { if (k === n) b.setVisible(false); }); });
}

/** THE WORKSHOP: the master behind the bench, three customers in front of it, your last pieces under the beam. */
export class Lobby extends Stage {
  private t = 0; private folk: { o: Order; im: Phaser.GameObjects.Image; x: number; y: number; hop: number }[] = []; private sel = -1; private bub?: Phaser.GameObjects.Container; private hung: { im: Phaser.GameObjects.Image; id: number; ph: number }[] = []; private wait: Orn[]; private idle = 9; private night: boolean; private k = 1; private beam: number;
  constructor(h: Host, seed: number, arrive: boolean) {
    super(h); const s = h.s, by = h.rows.bottom - 40, vs = visitors(h.sv, seed, h.q.get('glOrder') ?? undefined); this.night = vs.some((v) => v.night); h.lathe.go.setVisible(false); h.master.goto(372, 0, 400); this.beam = Math.max(0, GY - 522 * Math.min(1, H / 1400)) + 66;
    if (this.night) { this.add(s.add.rectangle(0, 0, W, H, 0x0a0a3c, 0.42).setOrigin(0).setDepth(30)); this.img(96, GY - 180, 'glow', 31).setTint(0xff8a30).setBlendMode(ADD).setDisplaySize(460, 460).setAlpha(0.8); this.add(lacquerLabel(s, h.P, W / 2, h.rows.top + 134, h.tt('night'), { quiet: true, size: 27 })).setDepth(1300); }
    const pan = h.art.panelTop, fy = pan + 110, k = Math.min(1.95, (fy - BENCH - 90) / 250); this.k = k; this.add(s.add.image(0, H, T('bench')).setOrigin(0, 1).setDepth(240)).setCrop(0, pan - BENCH + 14, W, H); vs.forEach((o, i) => { const x = 124 + i * 236, key = h.art.person(o.who, 1.6), im = this.img(x + (arrive ? 0 : 620), fy, key, 220).setOrigin(0.5, 258 / 270).setScale(k / 1.6); this.folk.push({ o, im, x, y: fy, hop: 0 }); if (!arrive) this.tween({ targets: im, x, duration: 700 + i * 160, ease: 'Sine.easeOut' }); h.pos['who' + i] = [x, fy - 100]; });
    const row = (k: string, x: number, t: string, f: () => void, size: number, minW: number, quiet: boolean): void => { this.add(lacquerButton(s, h.P, x, by, t, f, { size, minW, quiet })); h.pos[k] = [x, by]; };
    row('free', 116, h.tt('free'), () => { h.order = null; h.go('shape'); }, 25, 196, true); row('take', W / 2, h.tt('take'), () => this.take(), 36, 268, false); row('cabinet', W - 116, `${h.tt('cabinet')} ${h.sv.orn.length || ''}`.trim(), () => h.go('cabinet'), 25, 196, true);
    this.wait = h.sv.orn.slice(-5); if (h.sv.fav !== null) { const f = h.sv.orn.find((o) => o.id === h.sv.fav); if (f && !this.wait.includes(f)) this.wait = [f, ...this.wait.slice(-4)]; } this.after(arrive ? 500 : 1000, () => { if (this.sel < 0) this.pick(0); }); this.after(250, () => { if (this.sel < 0) h.master.text(h.tt('hello'), 1300); });
  }
  private take(): void { this.h.order = this.folk[Math.max(0, this.sel)].o; this.h.go('shape'); }
  private pick(i: number): void {
    if (this.sel === i && this.bub) return; this.sel = i; const { h } = this, f = this.folk[i]; f.hop = 0.6; h.snd('gl.dab', 0.8, 0.8 + i * 0.15); h.master.hush(); this.bub?.destroy(); const s = h.s, tx = s.add.text(0, 0, h.tt(`o.${f.o.id}.ask`), { fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: '#4a1a28', align: 'center', wordWrap: { width: 560 }, lineSpacing: 2 }).setOrigin(0.5, 0.42), w = Math.max(280, tx.width + 48), hh = tx.height + 44, X = Phaser.Math.Clamp(f.x, w / 2 + 16, W - w / 2 - 16), y = f.y - 246 * this.k - hh / 2 - 16, g = s.add.graphics(), q = Phaser.Math.Clamp(f.x - X, -w / 2 + 30, w / 2 - 30);
    g.fillStyle(h.P.ink, 0.3).fillRoundedRect(-w / 2 + 2, -hh / 2 + 5, w, hh, 24).fillStyle(0xfff3dc, 1).fillRoundedRect(-w / 2, -hh / 2, w, hh, 24).fillTriangle(q - 13, hh / 2 - 1, q + 13, hh / 2 - 1, q, hh / 2 + 18).lineStyle(3, h.P.gold, 1).strokeRoundedRect(-w / 2, -hh / 2, w, hh, 24); const kids: Phaser.GameObjects.GameObject[] = [g, tx, lacquerLabel(s, h.P, 0, -hh / 2 - 12, h.tt('w.' + f.o.who), { size: 21 })]; if (f.o.id === 'theatre' && h.sv.set.ref) { const k = h.thumb(h.sv.set.id); if (k) kids.push(s.add.image(w / 2 - 30, -hh / 2 - 40, k).setScale(0.45)); tx.setText(h.tt('h.set') + '. ' + h.tt('res.set', { n: h.sv.set.n })); }
    this.bub = this.add(s.add.container(X, y, kids).setDepth(1350).setScale(0.7).setBlendMode(NORMAL)); this.tween({ targets: this.bub, scale: 1, duration: 240, ease: 'Back.easeOut' }); for (const [j, o] of this.folk.entries()) o.im.setTint(j === i ? 0xffffff : 0xc4b4d4); this.idle = 12;
  }
  down(x: number, y: number): void { for (const [i, f] of this.folk.entries()) if (Math.abs(x - f.x) < 112 && y < f.y && y > f.y - 260 * this.k) { this.pick(i); return; } if (this.h.master.hit(x, y)) this.h.master.poke(); for (const q of this.hung) if (Math.hypot(q.im.x - x, q.im.y + 60 - y) < 60) { q.ph += 2; this.h.snd('gl.ting', 0.7, 0.8 + (q.id % 7) * 0.09); } }
  update(dt: number): void {
    this.t += dt; for (const [i, f] of this.folk.entries()) { f.hop = Math.max(0, f.hop - dt); f.im.y = f.y - Math.abs(Math.sin(f.hop * 10.4)) * 22; f.im.setAngle(Math.sin(this.t * 1.3 + i * 2) * 1.1); } this.idle -= dt; if (this.idle < 0) { this.idle = 14; this.h.master.say('m.idle'); }
    if (this.hung.length < this.wait.length) { const o = this.wait[this.hung.length], k = this.h.thumb(o.id); if (k) { const n = this.wait.length, x = W / 2 + (this.hung.length - (n - 1) / 2) * 128, y = this.beam; this.add(this.h.s.add.graphics().setDepth(18)).lineStyle(2, 0xf0c878, 0.8).lineBetween(x, y - 40, x, y + 6); const im = this.img(x, y, k, 19).setOrigin(0.5, 0.04).setScale(0.4).setAlpha(0); this.tween({ targets: im, alpha: 1, duration: 300 }); this.hung.push({ im, id: o.id, ph: this.hung.length * 1.3 }); } }
    for (const q of this.hung) q.im.setAngle(Math.sin(this.t * 1.6 + q.ph) * 4); this.h.master.update(dt, 0.25);
  }
  get info(): object { return { who: this.folk.map((f) => f.o.id), sel: this.sel, night: this.night }; }
}

/** THE CABINET: everything you have made; a tap takes one down to turn it in your fingers. */
export class Cabinet extends Stage {
  private cells: { o: Orn; x: number; y: number; im?: Phaser.GameObjects.Image }[] = []; private open: { o: Orn; v: Stage & Shelf } | null = null; private cw = 158; private ch: number;
  constructor(h: Host) {
    super(h); const s = h.s, top = h.rows.top + 104, bot = h.rows.bottom + 6, ph = bot - top; h.lathe.go.setVisible(false); this.add(s.add.rectangle(0, 0, W, H, 0x0c0420, 0.55).setOrigin(0).setDepth(1390)); this.add(lacquerPanel(s, h.P, W / 2, (top + bot) / 2, W - 32, ph)).setDepth(1400); this.add(words(h, W / 2, top + 48, h.tt('cabinet'), 54, { title: true })).setDepth(1401); this.add(words(h, W / 2, top + 96, h.sv.orn.length ? h.tt('c.count', { n: h.sv.orn.length, m: CAB }) : h.tt('c.empty'), 25, { col: '#e8c8b0' })).setDepth(1401);
    const g = this.add(s.add.graphics().setDepth(1402)); this.ch = (ph - 156) / 6; for (let r = 0; r < 6; r++) { const y = top + 126 + (r + 1) * this.ch - 6; g.fillStyle(0x7a3a24, 1).fillRoundedRect(44, y, W - 88, 11, 4).fillStyle(0xe8a860, 0.9).fillRect(46, y, W - 92, 3); } [...h.sv.orn].reverse().forEach((o, i) => { this.cells.push({ o, x: W / 2 + ((i % 4) - 1.5) * this.cw, y: top + 126 + Math.floor(i / 4) * this.ch }); }); if (this.cells[0]) h.pos.cell0 = [this.cells[0].x, this.cells[0].y + this.ch / 2]; h.master.hush();
  }
  update(): void { for (const c of this.cells) if (!c.im) { const k = this.h.thumb(c.o.id); if (!k) continue; const sc = Math.min(0.64, (this.ch - 6) / 262); c.im = this.img(c.x, c.y + 4, k, 1403).setOrigin(0.5, 0).setScale(sc); if (c.o.id === this.h.sv.fav) this.img(c.x + 52, c.y + 24, 'star', 1404).setTint(0xf2c14e).setScale(0.55); } this.open?.v.update(0.016); }
  down(x: number, y: number): void { if (this.open) { this.open.v.down(x, y); return; } const c = this.cells.find((q) => Math.abs(q.x - x) < this.cw / 2 && y > q.y && y < q.y + this.ch); if (c?.im) { this.h.snd('gl.ting', 0.8, 0.9); this.open = { o: c.o, v: new Shelf(this.h, c.o, () => this.back()) }; } }
  move(x: number, y: number): void { this.open?.v.move(x, y); } up(x: number, y: number): void { this.open?.v.up(x, y); }
  back(): boolean { if (this.open) { this.open.v.destroy(); this.open = null; this.h.lathe.go.setVisible(false); return true; } return false; }
  destroy(): void { this.open?.v.destroy(); super.destroy(); }
  get info(): object { return { n: this.cells.length, open: this.open?.o.id ?? null }; }
}
class Shelf extends Stage {
  private vs = 0.9; private lx = 0; private held = false; private px = 0; private ask = false; private cy: number;
  constructor(h: Host, o: Orn, private close: () => void) {
    super(h); const s = h.s, L = h.lathe, pw = W - 32, y0 = h.rows.top + 104, y1 = h.rows.bottom + 6; this.cy = (y0 + y1) / 2 - 60; this.add(s.add.rectangle(0, 0, W, H, 0x0c0420, 0.4).setOrigin(0).setDepth(1410)); this.add(lacquerPanel(s, h.P, W / 2, (y0 + y1) / 2, pw, y1 - y0)).setDepth(1411); this.img(W / 2, this.cy, 'glow', 1412).setTint(0x7a3a9a).setDisplaySize(720, 720).setAlpha(0.6);
    restore(L, o); L.zoom = fit(L.body, 380, Math.min(430, y1 - y0 - 420)); L.go.setVisible(true).setRotation(0).setDepth(1413).setPosition(W / 2, this.cy - (L.body.L * L.zoom) / 2); this.img(W / 2, L.go.y + 8, T('cap'), 1414).setOrigin(0.5, 0.86).setScale(0.9); this.add(words(h, W / 2, y0 + 62, fullName(h.tt, o.n), 50, { title: true })).setDepth(1414); if (o.who) this.add(words(h, W / 2, y0 + 116, h.tt('w.' + o.who), 25, { col: '#e8c8b0' })).setDepth(1414); for (let i = 0; i < 3; i++) this.img(W / 2 - 54 + i * 54, y1 - 236, 'star', 1414).setScale(0.68).setTint(i < o.st ? 0xf2c14e : 0x5a4a70);
    const b1 = this.add(lacquerButton(s, h.P, W / 2 - 165, y1 - 120, h.tt('c.sign'), () => { h.sv.fav = o.id; h.put(); h.snd('gl.ring', 1); s.tweens.add({ targets: b1, scale: { from: 1.12, to: 1 }, duration: 260 }); }, { size: 26, minW: 290 })).setDepth(1420); h.pos.sign = [W / 2 - 165, y1 - 120];
    const b2 = this.add(lacquerButton(s, h.P, W / 2 + 165, y1 - 120, h.tt('c.break'), () => { if (!this.ask) { this.ask = true; (b2.list.find((q) => q instanceof Phaser.GameObjects.Text) as Phaser.GameObjects.Text).setText(h.tt('c.sure')); return; } h.snd('gl.smash', 1); h.buzz([30, 30, 60]); h.sv.orn = h.sv.orn.filter((q) => q !== o); if (h.sv.fav === o.id) h.sv.fav = null; h.sv.shards++; h.put(); this.close(); h.go('cabinet'); }, { size: 26, minW: 290, quiet: true })).setDepth(1420); h.pos.smash = [W / 2 + 165, y1 - 120];
  }
  down(x: number): void { this.held = true; this.px = this.lx = x; } move(x: number): void { this.px = x; } up(): void { this.held = false; }
  update(dt: number): void { if (this.held) { const v = (this.px - this.lx) / dt / 130; this.lx = this.px; this.vs = near(this.vs, -v, 16, dt); } else this.vs = near(this.vs, this.vs < 0 ? -0.9 : 0.9, 0.9, dt); this.h.lathe.spin += this.vs * dt; }
}

/** THE MOMENT: the finished thing turns in the light, its customer says what they think. */
export class Result extends Stage {
  private t = 0; private glow: Phaser.GameObjects.Image; private rays: Phaser.GameObjects.Image[]; private z1: number; private folk?: Phaser.GameObjects.Image; private cap: Phaser.GameObjects.Image; private y: number;
  constructor(h: Host, o: Orn, r: { mood: 'love' | 'ok' | 'odd'; gift?: string; set?: number }) {
    super(h); const s = h.s, L = h.lathe; this.y = h.rows.top + 300 + Math.max(0, (H - 1200) * 0.12); this.z1 = fit(L.body, 330, Math.min(380, H * 0.27)); const d = this.add(s.add.rectangle(0, 0, W, H, 0x0c0428, 0).setOrigin(0).setDepth(60)); this.tween({ targets: d, fillAlpha: 0.62, duration: 450 }); this.rays = [0, 1].map((i) => this.img(W / 2, this.y, 'spark', 61).setBlendMode(ADD).setTint(i ? 0xffa040 : 0xffe0a0).setAlpha(0).setScale(26 - i * 6)); this.glow = this.img(W / 2, this.y, 'glow', 62).setBlendMode(ADD).setTint(0xff9a50).setAlpha(0).setDisplaySize(820, 820); this.tween({ targets: this.glow, alpha: 0.5, duration: 700 }); this.rays.forEach((q) => this.tween({ targets: q, alpha: 0.16, duration: 900 }));
    this.cap = this.img(0, 0, T('cap'), 121).setOrigin(0.5, 0.86).setScale(0.9); h.snd('gl.grand', 1); h.master.hush(); h.master.goto(372, 640);
    const y1 = this.y + this.z1 * L.body.L * 0.5 + 66, bot = h.rows.bottom - 40, nm = this.add(words(h, W / 2, Math.min(y1, this.y + 236), fullName(h.tt, o.n), 58, { title: true }).setDepth(130).setAlpha(0)); this.tween({ targets: nm, alpha: 1, y: nm.y - 8, delay: 350, duration: 400 }); const sy = nm.y + 74; for (let i = 0; i < 3; i++) { const im = this.img(W / 2 - 78 + i * 78, sy, 'star', 130).setScale(0.01).setTint(i < o.st ? 0xf2c14e : 0x55486e); this.tween({ targets: im, scale: 1.08, delay: 650 + i * 210, duration: 340, ease: 'Back.easeOut', onStart: () => { if (i < o.st) h.snd('star', 1, 1 + i * 0.12); } }); }
    const top = sy + 62, k = Math.min(1.75, (bot - 130 - top) / 250); this.after(1150, () => {
      const line = o.who && h.order ? h.tt(h.order.id === 'theatre' && r.set === 1 ? 'o.theatre.first' : `o.${h.order.id}.${r.mood}`) : h.tt('r.' + r.mood), side = !!o.who; if (o.who) { this.folk = this.img(W + 160, top + 250 * k, h.art.person(o.who, 1.6), 131).setOrigin(0.5, 258 / 270).setScale(k / 1.6); this.tween({ targets: this.folk, x: 572, duration: 420, ease: 'Back.easeOut' }); }
      const tx = words(h, 0, 0, line, 32, { col: '#4a1a28', wrap: side ? 370 : 560 }).setShadow(0, 0, '', 0), w = tx.width + 40, hh = tx.height + 34, by = top + (side ? Math.max(hh / 2 + 10, 78 * k) : hh / 2 + 24), bx = side ? 572 - 74 * k - 26 - w / 2 : W / 2, g = s.add.graphics().fillStyle(0xfff3dc, 1).fillRoundedRect(-w / 2, -hh / 2, w, hh, 24).lineStyle(3, h.P.gold, 1).strokeRoundedRect(-w / 2, -hh / 2, w, hh, 24); if (side) g.fillStyle(0xfff3dc, 1).fillTriangle(w / 2 - 2, -14, w / 2 - 2, 16, w / 2 + 24, 6); const b = this.add(s.add.container(Math.max(16 + w / 2, bx), by, [g, tx]).setDepth(132).setScale(0.6).setBlendMode(NORMAL)); this.tween({ targets: b, scale: 1, duration: 260, ease: 'Back.easeOut' }); h.snd('gl.dab', 0.9); if (r.mood === 'love') h.buzz([12, 40, 12]);
      const ex = [r.set ? h.tt('res.set', { n: r.set }) : '', r.gift ? h.tt('g.new', { x: h.tt('g.' + r.gift) }) : h.tt('res.fir')].filter(Boolean).join('\n'), t2 = this.add(words(h, W / 2, bot - 86, ex, 27, { col: r.gift ? '#ffd890' : '#e8c8d8' }).setDepth(133).setAlpha(0)); this.tween({ targets: t2, alpha: 1, delay: 400, duration: 350, onStart: () => { if (r.gift) h.snd('gl.mirror', 0.6); } });
    });
    this.after(1500, () => { this.add(lacquerButton(s, h.P, W / 2, bot, h.tt('home'), () => h.go('lobby'), { size: 34, minW: 340 })); h.pos.home = [W / 2, bot]; });
  }
  update(dt: number): void { this.t += dt; const L = this.h.lathe, d = (L.body.L * L.zoom) / 2; L.zoom = near(L.zoom, this.z1, 5, dt); L.spin += dt * 0.95; const sw = Math.sin(this.t * 1.7) * 0.05 * Math.exp(-this.t * 0.12), y = near(L.go.y + d, this.y, 5, dt) - d, x = near(L.go.x, W / 2, 6, dt); L.go.setDepth(120).setRotation(sw).setPosition(x, y); this.cap.setPosition(x + sw * 6, y + 8).setRotation(sw); this.rays.forEach((r, i) => r.setRotation(this.t * (i ? -0.12 : 0.09))); if (this.folk) this.folk.setAngle(Math.sin(this.t * 3) * 1.6); this.h.master.update(dt, 0); }
  down(x: number, y: number): void { if (Math.hypot(x - W / 2, y - this.y) < 170) this.h.snd('gl.ting', 0.8, 0.9); }
}

