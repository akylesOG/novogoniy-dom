import Phaser from 'phaser';
import { FONT_TITLE, FONT_UI, H, W } from '../../core/style';
import { PERSON, lacquerButton, lacquerPanel, mix, type FairPalette, type PersonLook } from '../../fair';
import { T } from './art';
import { ALL_DRUMS } from './music';
import { GUESTS } from './people';
import { GOODS, drumOf, starsOf, type Good, type OrganSave } from './state';

/** SHEETS over the square: the rack of drums, the book of listeners, the workshop, the hat at the end of an evening. */
type TT = (k: string, v?: Record<string, string | number>) => string;
export type Spots = Record<string, [number, number]>;
export const words = (s: Phaser.Scene, x: number, y: number, t: string, z: number, o: { col?: string; wrap?: number; title?: boolean; left?: boolean } = {}): Phaser.GameObjects.Text => s.add.text(x, y, t, { fontFamily: o.title ? FONT_TITLE : FONT_UI, fontSize: `${z}px`, fontStyle: o.title ? 'normal' : 'bold', color: o.col ?? '#fff1d6', align: o.left ? 'left' : 'center', wordWrap: { width: o.wrap ?? 560 }, lineSpacing: 1, padding: { x: 4, y: 3 } }).setOrigin(o.left ? 0 : 0.5, 0.5);
const fit = (t: Phaser.GameObjects.Text, w: number): Phaser.GameObjects.Text => (t.width > w ? t.setScale(w / t.width) : t);

export class Sheet {
  box: Phaser.GameObjects.Container; spots: Spots = {}; private gone = false; top: number; h: number;
  constructor(readonly s: Phaser.Scene, readonly P: FairPalette, h: number, readonly kind: string, private closed: () => void, closable = true) {
    this.h = Math.min(h, H - 190); const cy = Math.max(H / 2, 120 + this.h / 2); this.top = -this.h / 2; const shade = s.add.rectangle(0, 0, W * 2, H * 2, P.ink, 0.5).setInteractive(); this.box = s.add.container(W / 2, cy + 50, [shade]).setDepth(2100).setAlpha(0).setBlendMode(Phaser.BlendModes.NORMAL);
    const hit = s.add.zone(0, 0, 664, this.h).setInteractive(); this.box.add([lacquerPanel(s, P, 0, 0, 664, this.h), hit]); if (closable) shade.on('pointerup', () => this.close()); s.tweens.add({ targets: this.box, alpha: 1, y: cy, duration: 260, ease: 'Back.easeOut' }); this.cy = cy;
  }
  private cy: number;
  add<X extends Phaser.GameObjects.GameObject>(o: X): X { this.box.add(o); return o; }
  spot(n: string, x: number, y: number): void { this.spots[n] = [W / 2 + x, this.cy + y]; }
  button(n: string, x: number, y: number, t: string, fn: () => void, o: { size?: number; quiet?: boolean; minW?: number } = {}): void { this.add(lacquerButton(this.s, this.P, x, y, t, fn, o)); this.spot(n, x, y); }
  tile(n: string, x: number, y: number, w: number, h: number, on: boolean, fn: (() => void) | null): Phaser.GameObjects.Container {
    const P = this.P, g = this.s.add.graphics(); g.fillStyle(on ? P.red : mix(P.redDeep, P.ink, fn ? 0.35 : 0.7), 1).fillRoundedRect(-w / 2, -h / 2, w, h, 18).lineStyle(on ? 4 : 2, on ? P.goldLit : P.gold, fn ? 1 : 0.35).strokeRoundedRect(-w / 2, -h / 2, w, h, 18); const c = this.s.add.container(x, y, [g]).setSize(w, Math.max(88, h)).setBlendMode(Phaser.BlendModes.NORMAL);
    if (fn) { c.setInteractive({ useHandCursor: true }); c.on('pointerdown', () => c.setScale(0.96)).on('pointerout', () => c.setScale(1)).on('pointerup', () => { c.setScale(1); fn(); }); } this.spot(n, x, y); return this.add(c);
  }
  close(): void { if (this.gone) return; this.gone = true; this.s.tweens.killTweensOf(this.box); this.s.tweens.add({ targets: this.box, alpha: 0, y: this.box.y + 30, duration: 160, onComplete: () => this.box.destroy() }); this.box.list.forEach((o) => (o as Phaser.GameObjects.GameObject).input && ((o as Phaser.GameObjects.GameObject).input!.enabled = false)); this.closed(); }
}
/** a head and shoulders, whatever the size of the person: z = height on the screen */
const portrait = (s: Phaser.Scene, key: string, l: PersonLook, x: number, y: number, z: number): Phaser.GameObjects.Image => { const im = s.add.image(x, y, key), f = im.frame, q = l.size ?? 1, u = f.height / PERSON.h, top = Math.max(0, (PERSON.base - (q < 0.8 ? 262 : 250) * q) * u), hh = 142 * q * u; im.setCrop(0, top, f.width, hh).setOrigin(0.5, (top + hh / 2) / f.height).setScale(z / hh); return im; };

export function rack(s: Phaser.Scene, P: FairPalette, tt: TT, sv: OrganSave, want: string[], pick: (id: string) => void, closed: () => void): Sheet {
  const ids = [...ALL_DRUMS, 'own0', 'own1', 'own2'], rows = Math.ceil(ids.length / 2), rh = Math.min(104, (H - 340) / rows), sh = new Sheet(s, P, 130 + rows * rh, 'rack', closed); sh.add(words(s, 0, sh.top + 54, tt('drums'), 50, { title: true }));
  ids.forEach((id, i) => {
    const x = i % 2 ? 160 : -160, y = sh.top + 100 + rh * (Math.floor(i / 2) + 0.5), open = id.startsWith('own') || sv.drums.includes(id), c = sh.tile(id, x, y, 304, rh - 12, sv.last === id, open ? () => { sh.close(); pick(id); } : null);
    if (!open) { c.add(words(s, 0, 0, tt('d.lost'), 21, { col: '#b79ab0', wrap: 280 })); return; } const d = drumOf(sv, id), face = s.add.image(-122, 0, T('wish'), d.mood).setScale(0.58); c.add(face); if (want.includes(d.mood) && sv.last !== id) { s.tweens.add({ targets: face, scale: 0.76, duration: 380, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); face.once('destroy', () => s.tweens.killTweensOf(face)); } const t = words(s, -92, sv.square === id ? -10 : 0, tt(`d.${id}`), 23, { left: true, wrap: 226 }); if (t.height > rh - 14) t.setScale((rh - 14) / t.height); c.add(t); if (sv.square === id) c.add(words(s, -92, rh / 2 - 24, `♪ ${tt('own.onsquare')}`, 16, { left: true, col: '#ffe08a', wrap: 240 }));
  }); return sh;
}

export function book(s: Phaser.Scene, P: FairPalette, tt: TT, sv: OrganSave, stamp: (l: PersonLook) => string, page: number, turn: (p: number) => void, closed: () => void): Sheet {
  const rh = Math.min(172, (H - 470) / 5), sh = new Sheet(s, P, 5 * rh + 230, 'book', closed); sh.add(words(s, 0, sh.top + 54, tt('book'), 50, { title: true }));
  GUESTS.slice(page * 5, page * 5 + 5).forEach((g, i) => {
    const y = sh.top + 100 + rh * (i + 0.5), n = Math.min(3, sv.friends[g.id] ?? 0); g.looks.forEach((l, k) => { const im = portrait(s, stamp(l), l, -250 + (g.looks.length > 1 ? (k ? 27 : -25) : 0), y, rh * 0.68); if (!n) im.setTint(0x6a5684); sh.add(im); });
    sh.add(fit(words(s, -184, y - rh * 0.3, tt(`n.${g.id}`), 27, { left: true, col: n ? '#ffe08a' : '#c9aec4' }), 330)); for (let k = 0; k < 3; k++) sh.add(s.add.image(196 + k * 38, y - rh * 0.3, T('wish'), 'heart').setScale(0.44).setTint(k < n ? 0xffffff : 0x4a3458)); const q = words(s, -184, y + rh * 0.13, n ? tt(`${g.id}.${n}`) : tt('b.unknown'), 24, { left: true, wrap: 480, col: n ? '#fff1d6' : '#a88aa4' }); if (q.height > rh * 0.66) q.setScale((rh * 0.66) / q.height); sh.add(q);
  });
  sh.button('page', 0, sh.h / 2 - 62, page ? '← 2/2' : '1/2 →', () => { sh.close(); turn(1 - page); }, { size: 28 }); return sh;
}

export function shop(s: Phaser.Scene, P: FairPalette, tt: TT, sv: OrganSave, buy: (g: Good) => void, closed: () => void): Sheet {
  const rh = Math.min(168, (H - 390) / 4), sh = new Sheet(s, P, 4 * rh + 170, 'shop', closed); sh.add(words(s, 0, sh.top + 50, tt('shop'), 50, { title: true })); sh.add(words(s, 0, sh.top + 100, tt('shop.kop', { n: sv.kop }), 25, { col: '#ffe08a' }));
  GOODS.forEach((g, i) => {
    const x = i % 2 ? 160 : -160, y = sh.top + 132 + rh * (Math.floor(i / 2) + 0.5), have = sv.goods.includes(g.id), c = sh.tile(g.id, x, y, 304, rh - 14, have, have ? null : () => buy(g.id)); const im = g.id === 'piccolo' || g.id === 'bells' ? s.add.image(-104, 0, T('stops'), `${g.id}.on`).setScale(0.82) : g.id === 'lights' ? s.add.image(-104, 0, T('bulbs')).setCrop(0, 0, 80, 40).setOrigin(40 / 720, 0.5).setScale(1.5) : s.add.image(-104, 0, T('figs'), g.id).setScale(0.86); if (have) c.setAlpha(1);
    c.add([im, fit(words(s, -52, -rh * 0.27, tt(`g.${g.id}`), 23, { left: true, wrap: 400 }), 196), words(s, -52, rh * 0.02, tt(`g.${g.id}.d`), 18, { left: true, wrap: 198, col: '#f0d2c0' }), words(s, -52, rh * 0.3, have ? tt('shop.have') : tt('shop.price', { n: g.price }), 23, { left: true, col: have ? '#a8e0a8' : sv.kop >= g.price ? '#ffe08a' : '#b08aa0' })]);
  }); return sh;
}

export interface Evening { quality: number; kop: number; happy: string[]; drum?: string; story: boolean }
export function result(s: Phaser.Scene, P: FairPalette, tt: TT, e: Evening, stamp: (l: PersonLook) => string, act: { again(): void; home(): void }, star: (i: number, on: boolean) => void): Sheet {
  const n = starsOf(e.quality), sh = new Sheet(s, P, 690 + (e.drum ? 50 : 0), 'result', () => {}, false); let y = sh.top + 60; sh.add(words(s, 0, y, tt(n > 1 ? 'res.title' : 'res.quiet'), 56, { title: true })); y += 94;
  for (let i = 0; i < 3; i++) { const im = sh.add(s.add.image(-110 + i * 110, y, 'star').setScale(0.01).setTint(i < n ? 0xffc83a : 0x5a4468)); s.tweens.add({ targets: im, scale: i === 1 ? 1.4 : 1.15, delay: 350 + i * 200, duration: 380, ease: 'Back.easeOut', onStart: () => star(i, i < n) }); }
  y += 104; sh.add(s.add.image(-96, y, T('hat')).setScale(0.9)); sh.add(words(s, 48, y, tt('res.kop', { n: e.kop }), 44, { col: '#ffe08a' })); y += 92; const faces = e.happy.slice(0, 8);
  sh.add(words(s, 0, y, e.happy.length ? tt('res.happy', { n: e.happy.length }) : tt('res.nobody'), 27, { wrap: 540 })); y += 82; faces.forEach((id, i) => { const g = GUESTS.find((q) => q.id === id); if (g) { const im = sh.add(portrait(s, stamp(g.looks[0]), g.looks[0], (i - (faces.length - 1) / 2) * 74, y, 96)); s.tweens.add({ targets: im, y: y - 9, duration: 330, delay: i * 90, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); } }); y += 86;
  if (e.story) { sh.add(words(s, 0, y, tt('res.new'), 25, { col: '#ffc0b0' })); y += 42; } if (e.drum) sh.add(words(s, 0, y, `♪ ${tt('ask.found')}: ${tt(`d.${e.drum}`)}`, 26, { col: '#ffe08a' }));
  sh.button('again', -152, sh.h / 2 - 72, tt('again'), act.again, { size: 29, minW: 270 }); sh.button('home', 152, sh.h / 2 - 72, tt('home'), act.home, { size: 29, minW: 270, quiet: true }); return sh;
}
