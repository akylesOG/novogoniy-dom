import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { FONT_UI, H, W } from '../../core/style';
import { iceButton, iceLabel, icePanel } from '../../mountain';
import { GUESTS, NIGHTS, SECRETS, starsOf, UPS, type Id, type Save, type Up } from './data';
import { portrait } from './doll';
import { say } from './sound';
import type { Outcome } from './night';
import type { World } from './world';

type Box = Phaser.GameObjects.Container;
type TT = (k: string, v?: Record<string, string | number>) => string;
const N = Phaser.BlendModes.NORMAL;
const text = (s: Phaser.Scene, x: number, y: number, t: string, size: number, col = '#eef7ff', wrap = 560): Phaser.GameObjects.Text => s.add.text(x, y, t, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color: col, align: 'center', wordWrap: { width: wrap }, lineSpacing: 1 }).setOrigin(0.5);
/** a dark curtain that takes every touch, with things on it; closes by itself */
export class Card {
  readonly c: Box; private shade: Phaser.GameObjects.Image; constructor(readonly s: Phaser.Scene, readonly onClose?: () => void, tap = true) { this.shade = s.add.image(0, 0, 'px').setOrigin(0).setDisplaySize(W, H).setTint(0x070b26).setAlpha(0).setDepth(1800).setInteractive(); s.tweens.add({ targets: this.shade, alpha: 0.62, duration: 220 }); if (tap) this.shade.on('pointerup', () => this.close()); this.c = s.add.container(0, 0).setDepth(1810).setBlendMode(N).setAlpha(0); s.tweens.add({ targets: this.c, alpha: 1, duration: 240 }); }
  add<T extends Phaser.GameObjects.GameObject>(o: T): T { this.c.add(o); return o; }
  close(): void { if (!this.c.active) return; const { s } = this; this.shade.disableInteractive(); for (const o of this.c.list) if (o.input) o.disableInteractive(); s.tweens.add({ targets: [this.shade, this.c], alpha: 0, duration: 180, onComplete: () => { this.shade.destroy(); this.c.destroy(); } }); this.onClose?.(); }
}
const paper = (s: Phaser.Scene, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics => s.add.graphics({ x, y }).fillStyle(0x040a22, 0.5).fillRoundedRect(-w / 2 + 4, -h / 2 + 12, w, h, 22).fillStyle(0xe8cf9c, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 22).fillStyle(0xfbeecb, 1).fillRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 16);
export function noteCard(s: Phaser.Scene, tt: TT, i: number, done: () => void): Card { const k = new Card(s, done), t = text(s, W / 2, H * 0.43, tt('note.' + i), 33, '#4a2c30', 500), h = t.height + 130; k.add(paper(s, W / 2, H * 0.43, 600, h)); k.add(t); const g = s.add.graphics({ x: W / 2, y: H * 0.43 - h / 2 }); g.fillStyle(0xc8322e, 1).fillCircle(0, 8, 13).fillStyle(0xff8a7a, 1).fillCircle(-4, 4, 4); k.add(g); say('snow', 0.5, 1.4); return k; }

/** Evening before the night: the empty hut, choice of the night, guestbook, telephone. */
export class Home {
  sel: number; private readonly c: Box; private name!: Phaser.GameObjects.Text; private stars: Phaser.GameObjects.Image[] = []; private arrows: Box[] = []; btn: Record<string, [number, number]> = {}; card: Card | null = null; private gone = false; bookOpen = false;
  constructor(readonly s: Phaser.Scene, readonly w: World, readonly sv: Save, readonly tt: TT, readonly go: (n: number) => void, sel?: number, all = false) {
    const max = all ? NIGHTS.length : Math.min(sv.n, NIGHTS.length), P = w.M.P; this.sel = Phaser.Math.Clamp(sel ?? max, 0, max); this.c = s.add.container(0, 0).setDepth(1500).setBlendMode(N); const y = H - 92, y2 = H - 212;
    const plate = iceLabel(s, P, W / 2, y2, ' ', { size: 30, minW: 470 }); this.name = text(s, W / 2, y2 - 1, '', 29, '#eef7ff', 2000); this.c.add([plate, this.name]); for (let i = 0; i < 3; i++) { const q = s.add.image(W / 2 - 42 + i * 42, y2 - 48, 'star').setScale(0.5); this.stars.push(q); this.c.add(q); }
    const arrow = (d: number) => { const b = iceButton(s, P, W / 2 + d * 298, y2, d < 0 ? '‹' : '›', () => { if (this.gone || this.card) return; this.sel = Phaser.Math.Clamp(this.sel + d, 0, max); this.show(max); }, { quiet: true, minW: 84, size: 40 }).setDepth(1500) as Box; this.arrows.push(b); return b; }; arrow(-1); arrow(1);
    const goBtn = iceButton(s, P, W / 2, y, tt('home.go'), () => { if (!this.gone && !this.card) { this.leave(); this.go(this.sel); } }, { minW: 330, size: 35 }).setDepth(1501); this.btn.go = [W / 2, y]; s.tweens.add({ targets: goBtn, scale: 1.035, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); this.arrows.push(goBtn as Box);
    const side = (x: number, key: string, id: string, f: () => void) => { const b = iceButton(s, P, x, y, '', () => { if (!this.gone && !this.card) f(); }, { quiet: true, minW: 104, size: 40 }).setDepth(1500), i = w.im(key, 0, 0, 0.7); b.add(i); this.btn[id] = [x, y]; this.arrows.push(b as Box); }; side(86, 'w.story', 'book', () => this.book()); if (sv.up.includes('phone')) side(W - 86, 'w.company', 'phone', () => this.book(true)); this.show(max);
  }
  private show(max: number): void { const n = this.sel, id = NIGHTS[n]?.id ?? 'any', b = this.sv.best[id] ?? 0; this.name.setText(this.tt('home.next', { n: n < NIGHTS.length ? n + 1 : Math.max(this.sv.n, NIGHTS.length) + 1, name: this.tt('n.' + id) })); if (this.name.width > 440) this.name.setScale(440 / this.name.width); else this.name.setScale(1); this.stars.forEach((q, i) => q.setVisible(b > 0).setTint(i < b ? 0xf2c14e : 0x3a4670)); this.arrows[0].setVisible(n > 0); this.arrows[1].setVisible(n < max); }
  private leave(): void { this.gone = true; this.s.tweens.add({ targets: [this.c, ...this.arrows], alpha: 0, duration: 260, onComplete: () => { this.c.destroy(); this.arrows.forEach((a) => a.destroy()); } }); }
  close(): boolean { if (!this.card) return false; this.card.close(); return true; }

  /** the guestbook: portraits, what they wrote, secrets; with the telephone somebody can be invited */
  book(phone = false): void {
    const { s, tt, sv, w } = this, P = w.M.P, k = (this.card = new Card(s, () => { this.card = null; this.bookOpen = false; })); this.bookOpen = true; this.quiet?.(); const top = Math.max(150, H * 0.5 - 610), hgt = Math.min(1180, H - top - 40), cy = top + hgt / 2; k.add(icePanel(s, P, W / 2, cy, 676, hgt).setInteractive(new Phaser.Geom.Rectangle(-338, -hgt / 2, 676, hgt), Phaser.Geom.Rectangle.Contains)); k.add(text(s, W / 2, top + 44, tt(phone ? 'home.phone' : 'home.book'), 40)); say('snow', 0.4, 1.5);
    const gap = Phaser.Math.Clamp((hgt - (sv.up.includes('phone') ? 672 : 600)) / 3, 78, 122), y0 = top + 140, page = paper(s, W / 2, y0 + gap * 3 + 118, 610, 196), pt = text(s, W / 2, y0 + gap * 3 + 108, tt('b.tap'), 28, '#4a2c30', 550); k.add(page); k.add(pt); let inv: Box | null = null;
    const pick = (id: Id | null, line?: string) => { inv?.destroy(); inv = null; if (!id) { pt.setText(line ?? tt('b.none')); return; } const v = sv.met[id] ?? 0; if (!v) { pt.setText(tt('b.none')); return; } const notes = Array.from({ length: Math.min(3, v) }, (_, i) => `«${tt(`g.${id}.book${i}`)}»`).slice(-2); pt.setText(`${tt('g.' + id)}\n${notes.join('\n')}`); pt.setScale(Math.min(1, 172 / pt.height)); if (sv.up.includes('phone')) { inv = iceButton(s, P, W / 2, y0 + gap * 3 + 262, tt(sv.inv === id ? 'b.invited' : 'b.invite'), () => { sv.inv = sv.inv === id ? null : id; this.onSave?.(); audio.play('ding', { volume: 0.5 }); pick(id); if (sv.inv) pt.setText(`${tt('g.' + id)}: ${tt('b.invited')}`); }, { size: 28 }) as Box; k.add(inv); this.btn.invite = [W / 2, y0 + gap * 3 + 262]; } };
    GUESTS.forEach((g, i) => { const x = 92 + (i % 6) * 107, y = y0 + Math.floor(i / 6) * gap, v = sv.met[g.id] ?? 0, z = portrait(s, w.M, g.id, x, y, 0.94, v ? 'happy' : 'ok'); if (!v) z.list.forEach((o) => (o as Phaser.GameObjects.Image).setTintMode(Phaser.TintModes.FILL).setTint(0x24407a)); k.add(z); for (let j = 0; j < Math.min(3, v); j++) k.add(w.im('w.heart', x - 16 + j * 16, y + 47, 0.24)); const hit = s.add.zone(x, y, 100, gap - 2).setInteractive(); hit.on('pointerup', () => { audio.play('tap'); s.tweens.add({ targets: z, scale: 0.9, duration: 110, yoyo: true }); pick(g.id); }); k.add(hit); this.btn['b.' + g.id] = [x, y]; });
    const ys = y0 + gap * 3 + (sv.up.includes('phone') ? 344 : 280); k.add(text(s, W / 2, ys, `${tt('b.secrets')} ${sv.sec.length}/${SECRETS.length}`, 30)); SECRETS.forEach((q, i) => { const on = sv.sec.includes(q.id), x = 122 + (i % 5) * 119, y = ys + 62 + Math.floor(i / 5) * 78, im = w.im('w.sec', x, y, 0.8); if (!on) im.setTintMode(Phaser.TintModes.FILL).setTint(0x24407a); k.add(im); const hit = s.add.zone(x, y, 112, 76).setInteractive(); hit.on('pointerup', () => { audio.play('tap'); const nm = (id: Id) => (sv.met[id] ? tt('g.' + id) : tt('b.who')); pick(null, on ? `${tt('s.' + q.id)}\n${tt(`s.${q.id}.a`)}\n${tt(`s.${q.id}.b`)}` : sv.met[q.a] || sv.met[q.b] ? tt(q.soup ? 'b.pair2' : 'b.pair', { a: nm(q.a), b: nm(q.b) }) : tt('b.nosec')); pt.setScale(Math.min(1, 172 / pt.height)); }); k.add(hit); });
  }
  onSave?: () => void; quiet?: () => void;
}

/** Morning: who slept well, a new secret, and something to build. */
export function result(s: Phaser.Scene, w: World, tt: TT, sv: Save, o: Outcome, extra: string | null, build: Up[], leave: (u: Up | null, again: boolean) => void): { btn: Record<string, [number, number]> } {
  const k = new Card(s, undefined, false), P = w.M.P, btn: Record<string, [number, number]> = {}, hb = build.length ? 1080 : 720, h = Math.min(hb, H - 90), cy = H / 2, top = cy - h / 2, z = h < hb ? h / hb : 1, Y = (v: number) => top + v * z; void sv;
  k.add(icePanel(s, P, W / 2, cy, 660, h)); k.add(text(s, W / 2, Y(54), tt('r.title'), 46)); const n = starsOf(o.quality); for (let i = 0; i < 3; i++) { const q = s.add.image(W / 2 - 84 + i * 84, Y(130), 'star').setScale(0.01).setTint(i < n ? 0xf2c14e : 0x3a4670); k.add(q); s.time.delayedCall(280 + i * 200, () => { if (!q.active) return; s.tweens.add({ targets: q, scale: 0.98, duration: 340, ease: 'Back.easeOut' }); if (i < n) audio.play('star', { pitch: 1 + i * 0.12 }); }); }
  const m = o.all.length, per = Math.min(m, 4), rows = Math.ceil(m / 4), sz = rows > 1 ? 0.86 : 1.15; o.all.forEach((id, i) => { const r = Math.floor(i / 4), c = r < rows - 1 ? per : m - (rows - 1) * 4, x = W / 2 + ((i % 4) - (c - 1) / 2) * 142, y = Y(rows > 1 ? 224 + r * 104 : 268); const ok = o.slept.includes(id); k.add(portrait(s, w.M, id, x, y, sz * z, ok ? 'happy' : 'grump')); if (ok) k.add(w.im('w.heart', x + 34, y + 26, 0.42)); });
  k.add(text(s, W / 2, Y(408), tt('r.slept', { n: o.slept.length, m }), 33)); let y = 460; for (const q of o.secrets) { k.add(text(s, W / 2, Y(y), tt('r.sec', { name: tt('s.' + q) }), 27, '#ffd87a')); y += 40; } if (extra) { k.add(text(s, W / 2, Y(y), extra, 27, '#ffd87a')); }
  let done = false; const end = (u: Up | null, again = false) => { if (done) return; done = true; leave(u, again); };
  if (build.length) { k.add(text(s, W / 2, Y(585), tt('r.build'), 28, '#eef7ff', 580)); build.forEach((u, i) => { const yy = Y(690 + i * 128), b = iceButton(s, P, W / 2, yy, `${tt('u.' + u)}\n${tt(`u.${u}.d`)}`, () => { say('bang', 0.5, 1.6); audio.play('success', { volume: 0.5 }); end(u); }, { minW: 560, size: 27 }); k.add(b); btn['u' + i] = [W / 2, yy]; }); }
  else { for (const [i, key] of (['r.home', 'r.again'] as const).entries()) { const x = W / 2 + (i ? 152 : -152); k.add(iceButton(s, P, x, Y(640), tt(key), () => end(null, i > 0), { minW: 270, size: 30, quiet: !i })); btn[i ? 'again' : 'home'] = [x, Y(640)]; } }
  return { btn };
}
/** what may be built next: three at a time */
export const offers = (sv: Save): Up[] => UPS.filter((u) => !sv.up.includes(u)).slice(0, 3);
