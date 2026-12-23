import Phaser from 'phaser';
import { FONT_TITLE, FONT_UI, H, W, hex } from '../../core/style';
import { canvas, glassLabel, glassPanel, mix, noise1, rgba, snowLoad, rng, taper, forestPalette } from '../../forest';
import { bank, baker, paintSky, plant, routePalette } from './art';
import { ROUTES, type Medal, type RouteId, type SkiSave } from './course';

export interface Setup { route: RouteId; wax: 0 | 1 | 2; rival: 'vaska' | 'semyon' | 'ghost'; hard: boolean; seed: number; snow: 0 | 1 | 2; temp: number; choices?: number[] }
export const MEET = ['hare', 'finch', 'fox', 'elk', 'aurora', 'moroz'] as const;
export type Meet = (typeof MEET)[number];
export const WAX_COL = [0x3d78c8, 0x8a55b8, 0xd8434e] as const;
const MEDAL_COL = [0x5b6684, 0xc98545, 0xcfd8e4, 0xf2c14e, 0x9fe3ff] as const;
type TT = (k: string, v?: Record<string, string | number>) => string;
export const mmss = (t: number): string => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const TEMPS = [-14, -6, 1];
export const snowOf = (seed: number, route: RouteId): { snow: 0 | 1 | 2; temp: number } => { const r = rng(seed * 17 + 3)(), s = (route === 'evening' ? (r < 0.55 ? 0 : r < 0.85 ? 1 : 2) : route === 'ridge' ? (r < 0.35 ? 0 : r < 0.75 ? 1 : 2) : r < 0.25 ? 0 : r < 0.6 ? 1 : 2) as 0 | 1 | 2; return { snow: s, temp: TEMPS[s] + Math.round((rng(seed + 8)() - 0.5) * 3) }; };

/** Medal with a ribbon; 0 = an empty place waiting for one. */
export function medal(s: Phaser.Scene, x: number, y: number, m: Medal, k = 1): Phaser.GameObjects.Graphics {
  const g = s.add.graphics({ x, y }).setScale(k); if (!m) { g.lineStyle(3, 0xffffff, 0.45).strokeCircle(0, 8, 22); return g; }
  const c = MEDAL_COL[m]; g.fillStyle(0xc93a46).fillTriangle(-20, -34, -2, -34, 4, -6).fillStyle(0xe8626b).fillTriangle(20, -34, 2, -34, -4, -6); g.fillStyle(mix(c, 0x20243c, 0.45)).fillCircle(0, 9.5, 25).fillStyle(c).fillCircle(0, 8, 24).fillStyle(mix(c, 0xffffff, 0.45)).fillCircle(-3, 5, 17).fillStyle(mix(c, 0x7a4a20, 0.12)).fillCircle(0, 8, 16);
  if (m === 4) { g.lineStyle(3.4, 0xffffff, 1); for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3; g.lineBetween(Math.cos(a) * 12, 8 + Math.sin(a) * 12, -Math.cos(a) * 12, 8 - Math.sin(a) * 12); } } else { g.fillStyle(0xffffff, 0.9); const p: Phaser.Math.Vector2[] = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 4.6 : 10.5; p.push(new Phaser.Math.Vector2(Math.cos(a) * r, 8 + Math.sin(a) * r)); } g.fillPoints(p, true); } return g;
}
export const text = (s: Phaser.Scene, x: number, y: number, t: string, size: number, o: { col?: number; title?: boolean; ox?: number; wrap?: number } = {}): Phaser.GameObjects.Text => s.add.text(x, y, t, { fontFamily: o.title ? FONT_TITLE : FONT_UI, fontSize: `${size}px`, color: hex(o.col ?? 0xfff4e2), fontStyle: o.title ? '' : 'bold', align: 'center', wordWrap: o.wrap ? { width: o.wrap } : undefined, shadow: { offsetX: 0, offsetY: 2, color: 'rgba(8,12,34,0.65)', blur: 7, fill: true } }).setOrigin(o.ox ?? 0.5, 0.5);

function paintCard(route: RouteId, w: number, h: number): HTMLCanvasElement {
  const P = routePalette(route), [cv, c] = canvas(w, h), r = rng(route.length * 9), B = bank(route, P, 4, 0.42), G = h * 0.66, nz = noise1(route.length), line = (x: number) => (route === 'ridge' ? G + 40 - x * 0.16 : route === 'evening' ? G - 6 : G + 6) + nz(x / 130) * 12;
  c.save(); c.beginPath(); c.roundRect(0, 0, w, h, 30); c.clip(); c.drawImage(paintSky(P, 5, w, h, { x: route === 'evening' ? 0.76 : 0.84, y: 0.27 }), 0, 0);
  for (const [n, hz, hh] of [[26, 0.72, 0.42], [13, 0.4, 0.68], [7, 0, 0.98]] as const) { const [lv, l] = canvas(w, h); for (let i = 0; i < n; i++) { const x = ((i + r() * 0.8) / n) * w, near = hz === 0; if (near && x > w * 0.3 && x < w * 0.68) continue; plant(l, B[Math.floor(r() * (route === 'birch' ? 3.6 : B.length))], x, line(x) - (near ? 0 : hz * 16) + 4, h * hh * (0.75 + r() * 0.35), r() < 0.4); } l.globalCompositeOperation = 'source-atop'; l.fillStyle = rgba(P.haze, hz); l.fillRect(0, 0, w, h); c.drawImage(lv, 0, 0); }
  const g = c.createLinearGradient(0, G - 20, 0, h); g.addColorStop(0, rgba(mix(P.snow, P.snowLit, 0.6))); g.addColorStop(0.5, rgba(mix(P.snow, P.snowShade, 0.4))); g.addColorStop(1, rgba(mix(P.snowShade, P.snowDeep, 0.6))); c.fillStyle = g; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 8) c.lineTo(x, line(x)); c.lineTo(w, h); c.fill();
  for (const [o, k] of [[18, 1], [29, 1.3]]) { c.strokeStyle = rgba(P.snowDeep, 0.6); c.lineWidth = 3 * k; c.beginPath(); for (let x = 0; x <= w; x += 10) c.lineTo(x, line(x) + o + x * 0.012 * k); c.stroke(); c.strokeStyle = rgba(P.snowLit, 0.9); c.lineWidth = 1.6; c.beginPath(); for (let x = 0; x <= w; x += 10) c.lineTo(x, line(x) + o + 3 + x * 0.012 * k); c.stroke(); }
  if (route === 'evening') { const x = w * 0.33, y = line(x) - 26, q = c.createLinearGradient(x, 0, x + 300, 0); q.addColorStop(0, 'rgba(255,226,160,0.75)'); q.addColorStop(1, 'rgba(255,226,160,0)'); c.fillStyle = q; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 310, y - 58); c.lineTo(x + 310, y + 74); c.fill(); }
  if (route === 'ridge') { c.fillStyle = rgba(P.snowLit, 0.5); for (let i = 0; i < 130; i++) { const x = r() * w, y = r() * h, l = 14 + r() * 46; taper(c, [x, y, x + l, y + l * 0.2], 0.6, 2.2); } }
  snowLoad(c, r, P, [[-10, h + 2], [w * 0.1, h - 6], [w * 0.2, h + 4]], () => 40, 1, 0.3);
  const s = c.createLinearGradient(0, h * 0.42, 0, h); s.addColorStop(0, 'rgba(8,14,40,0)'); s.addColorStop(1, 'rgba(8,14,40,0.72)'); c.fillStyle = s; c.fillRect(0, 0, w, h); c.restore();
  c.lineWidth = 2.5; c.strokeStyle = rgba(mix(P.halo, 0xffffff, 0.3), 0.55); c.beginPath(); c.roundRect(1.5, 1.5, w - 3, h - 3, 29); c.stroke(); return cv;
}

/** Route choice → a sheet with the thermometer, three waxes and a rival → go. */
export class Menu {
  sheet?: Phaser.GameObjects.Container; pos: Record<string, [number, number]> = {}; private set!: Setup; private P = forestPalette('night');
  constructor(private s: Phaser.Scene, private tt: TT, private save: SkiSave, top: number, bottom: number, private seed: number, private go: (o: Setup) => void, private tick: (n: string) => void) {
    const P = this.P, b = baker(s, P); s.add.image(0, 0, b.put('msky', paintSky(P, 8, W / 2, H / 2, { x: 0.8, y: 0.06 }, false))).setOrigin(0).setDisplaySize(W, H).setTint(0x9fb0dc);
    text(s, W / 2 + 14, top + 34, tt('title'), 60, { title: true });
    const y0 = top + 104, foot = 118, gap = 20, h = Math.min(400, (bottom + 34 - foot - y0 - gap * 2) / 3), w = 664;
    ROUTES.forEach((r, i) => {
      const y = y0 + i * (h + gap) + h / 2, key = b.put(`card.${r}`, paintCard(r, w, Math.round(h))), im = s.add.image(0, 0, key), m = (save.medals[r] ?? 0) as Medal, best = save.best[r];
      const c = s.add.container(W / 2, y, [im, text(s, -w / 2 + 30, h / 2 - 72, tt(`r.${r}`), 50, { title: true, ox: 0 }), text(s, -w / 2 + 32, h / 2 - 29, tt(`r.${r}.d`), 23, { ox: 0, col: 0xdbe8ff }), medal(s, w / 2 - 58, h / 2 - 82, m, 1.15), text(s, w / 2 - 58, h / 2 - 26, best ? mmss(best) : '–:––', 24)]).setSize(w, h).setInteractive({ useHandCursor: true });
      this.pos[r] = [W / 2, y]; s.tweens.add({ targets: c, y: { from: y + 40, to: y }, alpha: { from: 0, to: 1 }, duration: 420, delay: i * 80, ease: 'Cubic.easeOut' });
      c.on('pointerdown', () => c.setScale(0.98)).on('pointerout', () => c.setScale(1)).on('pointerup', () => { c.setScale(1); if (!this.sheet) { tick('tap'); this.open(r); } });
    });
    // who you have met out there
    const y = bottom - 14, n = MEET.length; text(s, W / 2, y - 48, tt('met', { n: MEET.filter((q) => save.met[q]).length, all: n }), 22, { col: 0xcfdcf6 });
    MEET.forEach((k, i) => { const got = save.met[k] ?? 0, x = W / 2 + (i - (n - 1) / 2) * 98; s.add.circle(x, y + 2, 31, 0x101a3c, 0.7).setStrokeStyle(2, got ? 0xffc76b : 0x8fa6d6, got ? 0.95 : 0.35); s.add.text(x, y + 2, got ? ICON[k] : '?', { fontSize: got ? '32px' : '28px', fontFamily: FONT_UI, color: '#8fa6d6' }).setOrigin(0.5); });
  }
  open(route: RouteId): void {
    const s = this.s, tt = this.tt, P = this.P, W2 = 672, HH = 660, y = H - HH / 2 - 22, sv = this.save, w = snowOf(this.seed, route), kids: Phaser.GameObjects.GameObject[] = [];
    this.set = { route, wax: 1, rival: (sv.rival as Setup['rival']) ?? (route === 'birch' ? 'vaska' : 'semyon'), hard: false, seed: this.seed, ...w }; if (this.set.rival === 'ghost' && !sv.ghost[route]) this.set.rival = 'vaska';
    if (!sv.runs) this.set.rival = 'vaska';
    const shade = s.add.rectangle(W / 2, H / 2, W, H, 0x060c22, 0.55).setInteractive().setDepth(100); const back = s.add.graphics().fillStyle(0x0b1536, 0.96).fillRoundedRect(-W2 / 2, -HH / 2, W2, HH, 34); kids.push(back, glassPanel(s, P, 0, 0, W2, HH));
    const T = (x: number, yy: number, t: string, z: number, o = {}) => { const q = text(s, x, yy, t, z, o); kids.push(q); return q; };
    T(0, -HH / 2 + 46, tt(`r.${route}`), 46, { title: true });
    // thermometer
    const th = s.add.graphics({ x: -278, y: -218 }); const mercury = () => th.clear().fillStyle(0xeaf3ff, 0.95).fillRoundedRect(-9, -44, 18, 66, 9).fillCircle(0, 28, 17).fillStyle(WAX_COL[this.set.snow]).fillCircle(0, 28, 12).fillRect(-4, -4 - this.set.snow * 13, 8, 34 + this.set.snow * 13); kids.push(th);
    const temp = T(-236, -214, '', 32, { ox: 0 }), say = T(-140, -214, '', 24, { ox: 0, col: 0xcfe0ff }), waxes: Phaser.GameObjects.Graphics[] = [], note = T(0, -34, '', 23, { col: 0xffdfa8, wrap: 610 });
    const cond = () => { mercury(); temp.setText(`${this.set.temp > 0 ? '+' : this.set.temp < 0 ? '−' : ''}${Math.abs(this.set.temp)}°`); say.setText(tt(`snow.${this.set.snow}`)); };
    const wax = () => { waxes.forEach((g, i) => { const on = this.set.wax === i; g.clear().fillStyle(0x0a1230, on ? 0.9 : 0.5).fillRoundedRect(-98, -44, 196, 88, 24).lineStyle(on ? 5 : 2, on ? 0xffc76b : 0xffffff, on ? 1 : 0.3).strokeRoundedRect(-98, -44, 196, 88, 24).fillStyle(mix(WAX_COL[i], 0x101430, 0.35)).fillRoundedRect(-82, -26, 46, 54, 8).fillStyle(WAX_COL[i]).fillRoundedRect(-80, -26, 42, 50, 8).fillStyle(0xf3ead8).fillRoundedRect(-78, -34, 38, 14, 5).fillStyle(0xffffff, 0.4).fillRect(-74, -16, 7, 32); }); const d = this.set.wax - this.set.snow; note.setText(tt(d === 0 ? 'wax.ok' : d > 0 ? 'wax.soft' : 'wax.hard')); };
    for (let i = 0; i < 3; i++) { const x = (i - 1) * 212, g = s.add.graphics({ x, y: -114 }); waxes.push(g); kids.push(g); T(x + 26, -128, tt(`wax.${i}`), 22); T(x + 26, -100, tt(`wax.${i}.t`), 20, { col: 0xb9cdf4 }); const z = s.add.zone(x, -114, 200, 96).setInteractive({ useHandCursor: true }).on('pointerup', () => { this.set.wax = i as 0 | 1 | 2; this.tick('scrape'); wax(); }); kids.push(z); this.pos[`wax${i}`] = [W / 2 + x, y - 114]; }
    // rivals
    const riv: { k: Setup['rival']; g: Phaser.GameObjects.Graphics; ok: boolean }[] = [], quip = T(0, 142, '', 23, { col: 0xcfe0ff, wrap: 610 });
    const rivals = () => { riv.forEach((r) => { const on = this.set.rival === r.k; r.g.clear().fillStyle(0x0a1230, on ? 0.9 : 0.5).fillRoundedRect(-98, -42, 196, 84, 24).lineStyle(on ? 5 : 2, on ? 0xffc76b : 0xffffff, on ? 1 : r.ok ? 0.3 : 0.12).strokeRoundedRect(-98, -42, 196, 84, 24); }); const gh = sv.ghost[route]; if (this.set.rival === 'ghost' && gh) { this.set.seed = gh.seed; this.set.temp = gh.temp; this.set.snow = snowOf(gh.seed, route).snow; } else { this.set.seed = this.seed; Object.assign(this.set, snowOf(this.seed, route)); } quip.setText(tt(`riv.${this.set.rival}.q`)); cond(); wax(); };
    (['vaska', 'semyon', 'ghost'] as const).forEach((k, i) => { const x = (i - 1) * 212, ok = k !== 'ghost' || !!sv.ghost[route], g = s.add.graphics({ x, y: 66 }); riv.push({ k, g, ok }); kids.push(g); T(x, 53, tt(`riv.${k}`), 25).setAlpha(ok ? 1 : 0.4); T(x, 82, k === 'ghost' ? (ok ? mmss(sv.best[route] ?? 0) : '—') : tt(`riv.${k}.m`), 20, { col: k === 'vaska' ? 0xcfd8e4 : 0xf2c14e }).setAlpha(ok ? 1 : 0.4); const z = s.add.zone(x, 66, 200, 92).setInteractive({ useHandCursor: true }).on('pointerup', () => { if (!ok) return; this.set.rival = k; this.tick('tap'); rivals(); }); kids.push(z); this.pos[k] = [W / 2 + x, y + 66]; });
    if ((sv.medals[route] ?? 0) >= 3) { const c = glassLabel(s, P, 0, 190, '', { size: 24 }); c.removeAll(true); const g = s.add.graphics(), q = text(s, 0, 0, tt('hard'), 24); c.add([g, q]); const d = () => g.clear().fillStyle(this.set.hard ? 0x9fe3ff : 0x0a1230, this.set.hard ? 0.35 : 0.5).fillRoundedRect(-250, -25, 500, 50, 25).lineStyle(this.set.hard ? 4 : 2, 0x9fe3ff, this.set.hard ? 1 : 0.4).strokeRoundedRect(-250, -25, 500, 50, 25); d(); c.setSize(500, 60).setInteractive().on('pointerup', () => { this.set.hard = !this.set.hard; this.tick('switch'); d(); }); kids.push(c); this.pos.hard = [W / 2, y + 190]; }
    rivals();
    const go = s.add.container(0, HH / 2 - 62), gg = s.add.graphics(); gg.fillStyle(0xe2703a).fillRoundedRect(-190, -42, 380, 84, 42).fillStyle(0xffffff, 0.18).fillRoundedRect(-178, -36, 356, 34, 17).lineStyle(3, 0xffe0b0, 0.9).strokeRoundedRect(-190, -42, 380, 84, 42); go.add([gg, text(s, 0, 0, tt('go'), 38)]); go.setSize(380, 96).setInteractive({ useHandCursor: true }).on('pointerdown', () => go.setScale(0.95)).on('pointerout', () => go.setScale(1)).on('pointerup', () => this.go(this.set)); kids.push(go); s.tweens.add({ targets: gg, alpha: 0.86, duration: 700, yoyo: true, repeat: -1 }); this.pos.go = [W / 2, y + HH / 2 - 62];
    const c = (this.sheet = s.add.container(W / 2, y + 160, kids).setDepth(101).setAlpha(0)); s.tweens.add({ targets: c, y, alpha: 1, duration: 320, ease: 'Back.easeOut' });
    shade.on('pointerup', (p: Phaser.Input.Pointer) => { if (p.y < y - HH / 2 - 10) this.close(); }); c.once('destroy', () => shade.destroy());
  }
  close(): boolean { if (!this.sheet) return false; this.sheet.destroy(); this.sheet = undefined; return true; }
}
export const ICON: Record<Meet, string> = { hare: '🐇', finch: '🐦', fox: '🦊', elk: '🦌', aurora: '✨', moroz: '🎅' };
