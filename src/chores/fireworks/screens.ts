import Phaser from 'phaser';
import { FONT_TITLE, FONT_UI, H, W } from '../../core/style';
import { lacquerButton, lacquerPanel } from '../../fair';
import { KIDS, T } from './art';
import { RAD } from './burst';
import { crooked } from './bench';
import { figures, NIGHT_AT, quality, read, starsOf, topSalts, unpack, wishers, type Design, type Look, type Wish } from './data';
import { ALBUM_FIGS, outline } from './figures';
import { FEET, G, MUZZLE } from './sky';
import { ADD, Stage, type Host } from './stage';

type Txt = Phaser.GameObjects.Text;
const text = (s: Phaser.Scene, x: number, y: number, t: string, size: number, o: { col?: string; title?: boolean; w?: number; d?: number } = {}): Txt => s.add.text(x, y, t, { fontFamily: o.title ? FONT_TITLE : FONT_UI, fontSize: `${size}px`, fontStyle: o.title ? '' : 'bold', color: o.col ?? '#fff1d6', align: 'center', wordWrap: { width: o.w ?? 600 }, shadow: { offsetX: 0, offsetY: 3, color: 'rgba(8,4,30,0.7)', blur: 8, fill: true } }).setOrigin(0.5).setDepth(o.d ?? 1310);
export { text };

/** THE SQUARE between jobs: three people with wishes, the table, the show, the album. Your shells open overhead now and then. */
export class Home extends Stage {
  readonly info = { sel: -1, who: [] as string[] }; private list: Wish[]; private who: Phaser.GameObjects.Image[] = []; private wait = 1.4; private bub?: Phaser.GameObjects.Container;
  constructor(h: Host, seed: number) {
    super(h); const s = h.s, sv = h.sv, R = h.rows; h.sky.dark(false); this.add(text(s, W / 2, R.top + 40, h.tt('title'), 46, { title: true }));
    this.list = wishers(sv, seed, h.q.get('fwWish') ?? undefined); this.info.who = this.list.map((w) => w.id); this.list.forEach((w, i) => { const x = 128 + i * 232, y = H - 142, im = this.img(x, y, h.art.person(w.id), 400 + i).setOrigin(0.5, 258 / 270).setScale(0.84); this.who.push(im); h.pos['who' + i] = [x, y - 90]; });
    const can = sv.made > 0; const b1 = this.add(lacquerButton(s, h.P, W / 2, H - 64, h.tt('make'), () => { h.wish = this.list[this.info.sel] ?? null; h.go('bench'); }, { size: 33, minW: 250 })), b2 = this.add(lacquerButton(s, h.P, 118, H - 64, h.tt('show'), () => { if (can) { h.night = false; h.go('show'); } else this.bubble(W / 2, H - 330, h.tt('first')); }, { size: 27, minW: 190, quiet: true })), b3 = this.add(lacquerButton(s, h.P, W - 118, H - 64, h.tt('album'), () => h.go('album'), { size: 27, minW: 190, quiet: true })); if (!can) b2.setAlpha(0.6); Object.assign(h.pos, { make: [b1.x, b1.y], show: [b2.x, b2.y], album: [b3.x, b3.y] });
    if (sv.shows >= NIGHT_AT) { const n = this.add(lacquerButton(s, h.P, W / 2, R.top + 126, h.tt('night'), () => { h.night = true; h.go('show'); }, { size: 27, minW: 280 })); h.pos.night = [n.x, n.y]; }
    this.after(260, () => this.pick(0)); if (sv.made === 0) this.after(1900, () => { if (sv.made === 0) h.hint(h.tt('safety')); });
  }
  private pick(i: number): void { this.info.sel = i; const h = this.h; this.who.forEach((w, k) => { w.setTint(k === i ? 0xffffff : 0x8a88b8); this.tween({ targets: w, scale: k === i ? 0.92 : 0.84, duration: 200, ease: 'Back.easeOut' }); }); this.bub?.destroy(); const w = this.list[i], im = this.who[i], tall = im.scale * 218 * (KIDS.includes(w.id) ? 0.76 : 1); this.bubble(im.x, im.y - tall - 14, h.tt(`w.${w.id}.ask`), 9e6); this.bub = (this as unknown as { own: Phaser.GameObjects.Container[] }).own.at(-1); h.snd('fw.hm', 0.5, 1.2 + i * 0.12); }
  down(x: number, y: number): void { const i = this.who.findIndex((w) => Math.abs(w.x - x) < 90 && y > w.y - 210 && y < w.y + 16); if (i >= 0) { if (i !== this.info.sel) this.pick(i); return; } if (y < G - 40 && this.h.sv.shells.length) this.pop(x, Phaser.Math.Clamp(y, this.h.rows.top + 200, G - 260)); }
  private pop(x: number, y: number): void { const L = this.h.sv.shells, d = L[Math.floor(Math.random() * L.length)]; this.h.sky.fire(d, 640, MUZZLE - 20, x, y, { loud: 0.4, R: 120 }); this.wait = 6; }
  update(dt: number): void { this.wait -= dt; if (this.wait < 0 && this.h.sv.shells.length) this.pop(120 + Math.random() * 480, this.h.rows.top + 230 + Math.random() * Math.max(40, G - 660 - this.h.rows.top)); }
}

/** THE SHOT: the table sinks away, the shell climbs, the square looks up, somebody says what they saw. */
export class Shot extends Stage {
  readonly info = { shown: false, f: '', stars: 0, q: 0, open: false }; private saved = false; private look: Look; private q: number;
  constructor(h: Host, private d: Design, private view = false) {
    super(h); this.look = read(unpack(d.p), d.w); this.q = quality(this.look, view ? null : h.wish); d.st = starsOf(this.q); this.info.f = this.look.f; this.info.stars = d.st; this.info.q = this.q; h.hint(''); h.sky.dark(true); this.after(view ? 200 : 520, () => this.go(true));
  }
  private get y(): number { return Math.max(this.h.rows.top + 350, Math.min(H * 0.34, G - 520)); }
  private go(first: boolean): void {
    const h = this.h, bad = crooked(this.d), y = this.y; h.master.hide(false);
    h.sky.fire(this.d, 604, MUZZLE - 6, bad ? 120 : W / 2, bad ? G - 260 : y, { crooked: bad, R: RAD[this.d.w - 1] * 1.22, done: (o) => { this.info.open = true; h.buzz(this.d.w * 12); this.after(260, () => { h.snd(this.look.f === 'puff' ? 'fw.squeak' : 'fw.ooh', 0.9); h.sky.cheer(0.4 + this.q * 0.6); }); if (first) this.after(Math.min(2600, 900 + o.life * 420), () => this.verdict()); } });
  }
  private verdict(): void {
    const h = this.h, s = h.s, d = this.d, l = this.look, mishap = l.f === 'puff' || crooked(d); if (this.info.shown) return; this.info.shown = true; if (!mishap) { const ph = this.img(W / 2, this.y, h.photo(d), 150).setBlendMode(ADD).setAlpha(0), s1 = RAD[d.w - 1] * 1.22 * 2.6; ph.setDisplaySize(s1, s1); this.tween({ targets: ph, alpha: 0.36, delay: 900, duration: 1400 }); } const known = h.sv.figs[l.f] !== undefined; this.add(lacquerPanel(s, h.P, W / 2, H - 178, 700, 330).setDepth(1300)).setAlpha(0.94);
    this.add(text(s, W / 2, H - 306, h.tt('f.' + l.f), 50, { title: true })); if (l.f !== 'puff') this.add(text(s, W / 2, H - 264, topSalts(l).map((c) => h.tt('salt.' + c)).join(' · '), 22, { col: '#c8b8e8' })); if (!known && l.f !== 'puff') { const n = this.add(text(s, W - 96, H - 316, h.tt('new'), 26, { col: '#ffd46a' })); n.setAngle(8); this.tween({ targets: n, scale: 1.14, duration: 500, yoyo: true, repeat: 5 }); }
    if (!this.view) for (let i = 0; i < 3; i++) { const st = this.img(W / 2 + (i - 1) * 66, H - 218, 'star', 1311).setScale(0.01).setTint(i < d.st ? 0xffcf5a : 0x4a4470); this.tween({ targets: st, scale: 0.72, delay: 150 + i * 170, duration: 320, ease: 'Back.easeOut', onStart: () => { if (i < d.st) h.snd('fw.chime', 0.7, 1 + i * 0.25); } }); }
    const mood = this.q >= 0.76 ? 'love' : this.q >= 0.48 ? 'ok' : 'odd', key = mishap ? 'r.' + (l.f === 'puff' ? 'puff' : 'run') : !this.view && h.wish ? `w.${h.wish.id}.${mood}` : 'r.' + mood; const v = h.tt(key).split('|'); this.add(text(s, W / 2, H - (this.view ? 208 : 162), v[Math.floor(Math.random() * v.length)], 25, { w: 620 }));
    const by = H - 78, B = (k: string, x: number, f: () => void, quiet: boolean, w: number): void => { const b = this.add(lacquerButton(s, h.P, x, by, h.tt(k), f, { size: 26, minW: w, quiet })); b.setDepth(1320); h.pos[k] = [b.x, b.y]; };
    B('again', W / 2, () => this.go(false), true, 190); if (this.view) { B('close', W - 128, () => h.go('album'), false, 200); B('copy', 128, () => h.go('copy'), true, 200); } else { B('fix', 128, () => h.go('fix'), true, 200); if (l.f === 'puff') return; B('keep', W - 128, () => this.keep(), false, 200); }
    if (mishap) h.sky.pyro.hop();
  }
  private keep(): void { if (this.saved) return; this.saved = true; const h = this.h, r = h.judge(this.d, this.q); h.snd('fw.grand', 0.9); if (r.gift) { this.add(lacquerPanel(h.s, h.P, W / 2, H * 0.42, 560, 250).setDepth(1400)); this.add(text(h.s, W / 2, H * 0.42 - 62, h.tt('gift'), 27, { col: '#c8b8e8', d: 1410 })); const big = this.add(text(h.s, W / 2, H * 0.42 - 6, h.tt('g.' + r.gift), 42, { title: true, d: 1410, w: 500 })); this.add(text(h.s, W / 2, H * 0.42 + 66, h.tt('gd.' + r.gift), 24, { d: 1410, w: 500 })); this.tween({ targets: big, scale: { from: 0.6, to: 1 }, duration: 380, ease: 'Back.easeOut' }); let on = false; const next = (): void => { if (on) return; on = true; h.go('home'); }; this.after(400, () => h.s.input.once('pointerdown', next)); this.after(2700, next); } else this.after(650, () => h.go('home')); }
  back(): boolean { if (this.view) { this.h.go('album'); return true; } if (!this.saved) this.h.go('fix'); return true; }
}

/** THE SKY ALBUM: long-exposure photographs of your own bursts. A page nobody has found yet shows only a few chalk dots. */
export class Album extends Stage {
  readonly info = { open: '' }; private cells: { x: number; y: number; f: string; d?: Design }[] = []; private big: Phaser.GameObjects.GameObject[] = []; private cw: number; private queue: { d: Design; x: number; y: number }[] = []; picked: Design | null = null;
  constructor(h: Host) {
    super(h); const s = h.s, R = h.rows, have = figures(h.sv).length; h.sky.dark(true); this.add(s.add.rectangle(0, 0, W, H, 0x090a26, 0.86).setOrigin(0).setDepth(1290)); this.add(text(s, W / 2, R.top + 40, h.tt('albumT'), 46, { title: true })); this.add(text(s, W / 2, R.top + 92, h.tt('count', { n: have, m: ALBUM_FIGS.length }), 24, { col: '#c8b8e8' }));
    const cols = 5, rows = 5, top = R.top + 124, cw = (this.cw = Math.min(136, (R.bottom - top + 20) / rows)), ph = Math.min(cw + 58, (R.bottom - top + 20) / rows), named = ph > cw + 26, g = this.add(s.add.graphics().setDepth(1295)); ALBUM_FIGS.forEach((f, i) => { const x = W / 2 + ((i % cols) - (cols - 1) / 2) * cw, y = top + (Math.floor(i / cols) + 0.5) * ph, d = h.sv.shells.find((q) => q.id === h.sv.figs[f]), a = cw * 0.46; g.fillStyle(d ? 0x0c0e34 : 0x10123c, 1).fillRoundedRect(x - a, y - a, a * 2, a * 2, 12).lineStyle(d ? 3 : 1.5, d ? 0xf0b44a : 0x5a5a94, d ? 1 : 0.7).strokeRoundedRect(x - a, y - a, a * 2, a * 2, 12); this.cells.push({ x, y, f, d }); h.pos['cell' + i] = [x, y]; if (d && named) this.add(text(s, x, y + a + 17, h.tt('f.' + f), f === 'double' ? 17 : 20, { w: cw + 10, col: '#e8d8b8' })); if (d) this.queue.push({ d, x, y }); else { const o = outline(f); if (o) o.forEach((p, k) => { if (k % 3 === 0) g.fillStyle(0x9a98d0, 0.55).fillCircle(x + p[0] * a * 0.66, y + p[1] * a * 0.66, 2); }); else this.add(text(s, x, y, '?', 40, { col: '#5a5a94' })); } });
    if (!have) this.add(text(s, W / 2, R.bottom - 30, h.tt('albumE'), 24));
  }
  update(): void { const q = this.queue.shift(); if (q) { const im = this.img(q.x, q.y, this.h.photo(q.d), 1300).setDisplaySize(this.cw * 0.9, this.cw * 0.9), k = im.scale; this.tween({ targets: im, alpha: { from: 0, to: 1 }, scale: { from: k * 0.7, to: k }, duration: 260, ease: 'Back.easeOut' }); } }
  down(x: number, y: number): void { if (this.big.length) return; const c = this.cells.find((q) => Math.abs(q.x - x) < this.cw / 2 && Math.abs(q.y - y) < this.cw / 2); if (!c) return; const h = this.h, s = h.s; h.snd('fw.paper', 0.7); if (!c.d) { this.bubble(c.x, c.y - 20, h.tt('hint.' + c.f)); return; } this.info.open = c.f; const d = (this.picked = c.d), add = <G extends Phaser.GameObjects.GameObject>(o: G): G => { this.big.push(this.add(o)); return o; };
    add(s.add.rectangle(0, 0, W, H, 0x060720, 0.93).setOrigin(0).setDepth(1500)); const im = add(s.add.image(W / 2, H * 0.42, h.photo(d)).setDepth(1510).setDisplaySize(620, 620)); const k = im.scale; this.tween({ targets: im, scale: { from: k * 0.3, to: k }, duration: 420, ease: 'Cubic.easeOut' }); add(text(s, W / 2, H * 0.42 + 340, h.tt('f.' + d.f), 54, { title: true, d: 1510 })); add(text(s, W / 2, H * 0.42 + 390, [topSalts(read(unpack(d.p), d.w)).map((q) => h.tt('salt.' + q)).join(' · '), d.who ? h.tt('for', { x: h.tt(`w.${d.who}`) }) : ''].filter(Boolean).join('\n'), 24, { d: 1510, col: '#c8b8e8' }));
    const b = add(lacquerButton(s, h.P, W / 2 + 160, H - 80, h.tt('launch'), () => h.go('view'), { size: 29, minW: 260 })), e = add(lacquerButton(s, h.P, W / 2 - 160, H - 80, h.tt('copy'), () => h.go('copy'), { size: 29, minW: 260, quiet: true })); b.setDepth(1520); e.setDepth(1520); h.pos.launch = [b.x, b.y]; h.pos.copy = [e.x, e.y]; }
  back(): boolean { if (this.big.length) { this.big.forEach((o) => o.destroy()); this.big = []; this.info.open = ''; return true; } return false; }
}
void FEET; void T;
