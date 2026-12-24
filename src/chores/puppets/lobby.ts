import Phaser from 'phaser';
import { FONT_TITLE, FONT_UI, W } from '../../core/style';
import { lacquerButton, lacquerPanel, paintPoster } from '../../fair';
import { FACES, HEAD, Q, T, THINGS, type Art } from './art';
import { CAST, NEED, PRINT, has, open, type PupSave } from './data';
import { GALA_ENDS, PLAYS } from './plays';
import type { Who } from './sim';

type Obj = Phaser.GameObjects.GameObject; type Img = Phaser.GameObjects.Image;
export interface Desk { s: Phaser.Scene; art: Art; sv: PupSave; tt(k: string, v?: Record<string, string | number>): string; pos: Record<string, [number, number]>; snd(n: string, v?: number, p?: number): void; rows: { bottom: number } }
const N = Phaser.BlendModes.NORMAL;
const text = (d: Desk, x: number, y: number, t: string, z: number, o: { title?: boolean; col?: string; wrap?: number; ox?: number; align?: string } = {}): Phaser.GameObjects.Text => d.s.add.text(x, y, t, { fontFamily: o.title ? FONT_TITLE : FONT_UI, fontSize: `${z}px`, fontStyle: o.title ? 'normal' : 'bold', color: o.col ?? '#fff1d6', align: o.align ?? 'center', wordWrap: { width: o.wrap ?? 600 }, padding: { x: 6, y: 5 } }).setOrigin(o.ox ?? 0.5, 0.5);
export const ORDER = ['fir', 'ded', 'doc', 'star'] as const;
const endsOf = (id: string): Record<string, string> => (id === 'gala' ? GALA_ENDS : PLAYS.find((p) => p.id === id)!.ends);
export const count = (sv: PupSave, id: string): [number, number] => [sv.ends.filter((e) => e.startsWith(id + '.')).length, Object.keys(endsOf(id)).length];

export function bakePosters(art: Art): void { ORDER.forEach((id) => art.bake('bill.' + id, 160, 200, 80, 100, (c) => { c.scale(2.75, 2.75); paintPoster(c, art.P, 0, 0, PRINT[id]); }, 1)); }
/** a whole face, laughing or not, with its own hat */
function portrait(d: Desk, w: Who, x: number, y: number, k: number, laugh: boolean, hat: boolean): Phaser.GameObjects.Container {
  const F = FACES[w], im = (n: string, X: number, Y: number, z = 1): Img => d.s.add.image(X, Y, T(n)).setScale(z / Q), out: Obj[] = [im('head.' + w, 0, 0).setOrigin(HEAD.x / HEAD.w, HEAD.y / HEAD.h)];
  for (const i of [0, 1]) { const X = F.eyes[i], Y = F.eyes[2]; if (laugh) out.push(im('happy', X, Y, F.r)); else out.push(im('eye', X, Y, F.r), im(w === 'G' ? 'pupg' : 'pup', X, Y + 2, F.r)); out.push(im('brow', X + (i ? 1 : -1), Y - (laugh ? 30 : 24) * F.r).setFlipX(!!i).setTint(F.brow)); }
  out.push(im(laugh ? 'mouth.laugh' : 'mouth.smile', F.mouth[0], F.mouth[1], F.mouth[2])); if (w === 'P') out.push(im('nose', 0, 0).setOrigin(14 / 80, 85 / 60)); if (F.nose) { const t = THINGS.carrot; out.push(im('th.carrot', F.nose[0], F.nose[1]).setOrigin(t.x / t.w, 0.5)); }
  if (hat && F.hat) { const t = THINGS[F.hat]; out.push(im('th.' + F.hat, 0, F.hatY, F.hatS ?? 1).setOrigin(t.x / t.w, t.y / t.h)); } return d.s.add.container(x, y, out).setScale(k).setBlendMode(N);
}
/** who is on the bill: heads and things of that ending */
function picture(d: Desk, x: number, y: number, k: number, cast: string): Obj[] {
  const [who, thing] = cast.split(',') as [Who, string], w = d.s.textures.exists(T('head.' + who)) ? who : 'P', t = THINGS[thing] ?? THINGS.star, wears = !!t.hat && thing !== 'bublik', F = FACES[w], tall = thing === 'fir' || thing === 'bald', face = portrait(d, w, x - (wears ? 0 : 34 * k), y + (wears ? (tall ? 84 : 74) : 52) * k, k * (tall ? 0.62 : wears ? 0.95 : 1), true, !wears || thing === 'beard');
  const im = d.s.add.image(0, 0, T('th.' + (THINGS[thing] ? thing : 'star'))).setOrigin(t.x / t.w, t.y / t.h); if (wears) { face.add(im.setPosition(thing === 'beard' ? F.beard[0] : 0, thing === 'beard' ? F.beard[1] : F.hatY + (thing === 'fir' || thing === 'bald' ? 30 : 0)).setScale((thing === 'beard' ? 1 : Math.max(0.86, (F.hatS ?? 1) * 0.95)) / Q)); return [face]; } return [face, im.setOrigin(0.5).setPosition(x + 64 * k, y + 30 * k).setScale((k * Math.min(1, 120 / t.h)) / Q).setAngle(8)];
}

/** Lower half of the screen before a show: the playbills, the puppet for your hand, «just play». The stage above stays alive the whole time. */
export class Lobby {
  private own: Obj[] = []; private sheet: Obj[] = []; y0: number;
  constructor(private d: Desk, private on: { play(id: string): void; free(): void; who(w: Who): void }) {
    const { s, art, sv } = d, g = art.g, y = g.crowd + 8, h = g.H - y - 12, k = Math.min(1.08, h / 545); this.y0 = y; const add = <O extends Obj>(o: O, z = 210): O => { (o as unknown as Img).setDepth(z); this.own.push(o); return o; }; add(lacquerPanel(s, art.P, W / 2, y + h / 2, W - 20, h), 200);
    const cy = y + 30 + 96 * k; ORDER.forEach((id, i) => { const x = 98 + i * 175, ok = open(sv, id), [a, b] = count(sv, id), im = add(s.add.image(x, cy, T('bill.' + id)).setScale(0.96 * k).setAngle((i % 2 ? 1 : -1) * 1.4)); if (!ok) im.setTint(0x5a4a7a); add(text(d, x, cy + 134 * k, d.tt('t.' + id), 21, { wrap: 164, col: ok ? '#fff1d6' : '#a88ac0' })); add(text(d, x, cy + 184 * k, ok ? `${a} / ${b}` : '• • •', 25, { col: a === b && ok ? '#ffd460' : '#fff1d6' })); const st = sv.stars[id] ?? 0; for (let q = 0; q < st; q++) add(s.add.image(x - (st - 1) * 13 + q * 26, cy + 76 * k, 'star').setScale(0.42).setTint(0xffd460)); this.tap(x, cy + 34, 168, 290 * k, () => { d.snd('tap'); s.tweens.add({ targets: im, scale: { from: 1.03 * k, to: 0.96 * k }, duration: 240 }); this.open(id); }, 215); d.pos[id] = [x, cy]; });
    const gy = cy + 246 * k, okG = open(sv, 'gala'), [ga, gb] = count(sv, 'gala'); const bg = lacquerButton(s, art.P, W / 2, gy, okG ? `${d.tt('t.gala')}  ${ga}/${gb}` : `${d.tt('t.gala')} • • •`, () => this.open('gala'), { quiet: !okG, minW: 560, size: 29 }); add(bg, 212); d.pos.gala = [W / 2, gy];
    const by = Math.min(d.rows.bottom - 22, y + h - 58); const f = lacquerButton(s, art.P, 548, by, d.tt('free'), () => on.free(), { size: 27, minW: 230 }); add(f, 212); d.pos.free = [548, by]; const names = CAST.map(([w]) => w); names.forEach((w, i) => { const x = 66 + i * 78, ok = has(sv, w), kk = 0.36, head = d.s.textures.exists(T('head.' + w)), ring = add(s.add.graphics({ x, y: by })); ring.fillStyle(sv.who === w ? 0xc8322e : 0x2a1850, 1).fillCircle(0, 0, 36).lineStyle(3, sv.who === w ? 0xffe9a6 : 0xa8762a, 1).strokeCircle(0, 0, 36); if (ok && head) add(portrait(d, w, x, by + 26, kk, false, false), 211); else add(text(d, x, by, '?', 32, { col: '#a88ac0' }), 211); this.tap(x, by, 78, 92, () => { d.snd('tap'); if (ok) on.who(w); }, 215); d.pos['who' + w] = [x, by]; });
  }
  private tap(x: number, y: number, w: number, h: number, f: () => void, z: number, sheet = false): void { const q = this.d.s.add.zone(x, y, w, h).setDepth(z).setInteractive(); let armed = false; q.on('pointerdown', () => { armed = true; }).on('pointerout', () => { armed = false; }).on('pointerup', () => { if (armed) { armed = false; f(); } }); (sheet ? this.sheet : this.own).push(q); }
  get sheetOpen(): boolean { return this.sheet.length > 0; }
  /** one playbill close up: which endings you have seen, and a nudge towards the others */
  open(id: string): void {
    this.close(); const { s, art, sv, tt } = this.d, H = art.g.H, d = this.d, ok = open(sv, id), ends = Object.keys(endsOf(id)), rowH = Math.min(62, (H - 470) / ends.length), h = 330 + ends.length * rowH, cy = Math.max(H / 2, h / 2 + 120), top = cy - h / 2, add = <O extends Obj>(o: O, z = 2110): O => { (o as unknown as Img).setDepth(z); this.sheet.push(o); return o; };
    add(s.add.rectangle(W / 2, H / 2, W, H, 0x0a0628, 0.62).setInteractive(), 2100).on('pointerup', () => { this.close(); }); add(lacquerPanel(s, art.P, W / 2, cy, 640, h), 2105).setInteractive(new Phaser.Geom.Rectangle(-320, -h / 2, 640, h), Phaser.Geom.Rectangle.Contains); add(text(d, W / 2, top + 66, tt('t.' + id), 56, { title: true, wrap: 580 }));
    if (ok) { add(text(d, W / 2, top + 124, tt('ends'), 25, { col: '#f0b44a' })); ends.forEach((e, i) => { const y = top + 172 + i * rowH, got = sv.ends.includes(`${id}.${e}`); add(s.add.image(104, y, 'star').setScale(got ? 0.48 : 0.34).setTint(got ? 0xffd460 : 0x6a5288)); add(text(d, 136, y, got ? tt(`e.${id}.${e}`) : tt(`h.${id}.${e}`), got ? 28 : 25, { ox: 0, col: got ? '#fff1d6' : '#b8a0d0', wrap: 500, align: 'left' })); }); const by = top + h - 74; add(lacquerButton(s, art.P, W / 2, by, tt('play'), () => { this.close(); this.on.play(id); }, { minW: 300, size: 36 }), 2115); d.pos.start = [W / 2, by]; }
    else { add(text(d, W / 2, cy, tt('locked', { n: NEED[id] - sv.shows }), 31, { wrap: 520 })); }
  }
  close(): void { this.sheet.forEach((o) => o.destroy()); this.sheet = []; delete this.d.pos.start; }
  destroy(): void { this.close(); this.own.forEach((o) => o.destroy()); this.own = []; }
}

/** After the curtain: a fresh playbill for the ending you made */
export class Bill {
  private own: Obj[] = []; private c: Phaser.GameObjects.Container;
  constructor(d: Desk, play: string, end: string, r: { stars: number; fresh: boolean; lines: string[] }, next: () => void) {
    const { s, art, tt } = d, H = art.g.H, w = 560, h = Math.min(960, H - 260), cy = H / 2 + 30, top = -h / 2, z = h / 900, g = s.add.graphics(); g.fillStyle(0x0a0420, 0.45).fillRoundedRect(-w / 2 + 6, top + 14, w, h, 16).fillStyle(0xf7e6c8, 1).fillRoundedRect(-w / 2, top, w, h, 16).lineStyle(7, 0xc8322e, 1).strokeRoundedRect(-w / 2 + 16, top + 16, w - 32, h - 32, 10).lineStyle(2, 0xf0b44a, 1).strokeRoundedRect(-w / 2 + 25, top + 25, w - 50, h - 50, 8); const py = top + 300 * z; g.fillStyle(0x26357e, 1).fillCircle(0, py, 148 * z).lineStyle(6, 0xf0b44a, 1).strokeCircle(0, py, 148 * z); for (let i = 0; i < 24; i++) { const a = (i / 24) * 6.283; g.fillStyle(i % 2 ? 0xc8322e : 0xf0b44a, 1).fillCircle(Math.cos(a) * 164 * z, py + Math.sin(a) * 164 * z, 6); }
    const ink = '#7a1822', items: Obj[] = [g, text(d, 0, top + 74 * z, tt('t.' + play), 38, { title: true, col: ink, wrap: 480 }), ...picture(d, 0, py + 14 * z, 1.35 * z, endsOf(play)[end] ?? 'P,star'), text(d, 0, top + 526 * z, tt(`e.${play}.${end}`), 54, { title: true, col: ink, wrap: 490 }), text(d, 0, top + 598 * z, tt(r.fresh ? 'found' : 'again'), 26, { col: r.fresh ? '#c8322e' : '#8a5a4a' }), text(d, 0, top + 772 * z, r.lines.join('\n'), 25, { col: '#5a2a3a', wrap: 480 })]; const stars = [0, 1, 2].map((i) => s.add.image(-84 + i * 84, top + 662 * z, 'star').setScale(0.001).setTint(i < r.stars ? 0xf0a020 : 0xd8c0a8)); this.c = s.add.container(W / 2, cy + 40, [...items, ...stars]).setDepth(2100).setBlendMode(N).setAlpha(0).setAngle(-5);
    const shade = s.add.rectangle(W / 2, H / 2, W, H, 0x0a0628, 0.35).setDepth(2090).setInteractive(); this.own.push(shade, this.c); s.tweens.add({ targets: this.c, alpha: 1, y: cy, angle: -1, duration: 420, ease: 'Back.easeOut' }); stars.forEach((st, i) => s.tweens.add({ targets: st, scale: 0.98, delay: 420 + i * 190, duration: 320, ease: 'Back.easeOut', onStart: () => { if (i < r.stars) d.snd('star', 1, 1 + i * 0.12); } })); const by = cy + h / 2 - 28; const b = lacquerButton(s, art.P, W / 2, by, tt('on'), () => next(), { minW: 280, size: 34 }).setDepth(2120); this.own.push(b); d.pos.next = [W / 2, by];
  }
  destroy(): void { this.own.forEach((o) => o.destroy()); }
}
