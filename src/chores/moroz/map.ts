import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { H, W } from '../../core/style';
import { glow, hgrad, lacquerButton, lacquerLabel, lacquerPanel, lace, mix, onion, paintWindow, poly, rect, rgba, rnd, roofSnow, snowLoad, vgrad, type Ctx, type Fair } from '../../fair';
import { DORMER, bake, paintCat, paintDormer, paintHills } from './art';
import { allLit, cleared, firstOpen, has, medals, seedOf, unlocked, type Save } from './data';
import { text } from './hud';
import { DISTRICTS, type District } from './levels';
import type { LevelDef } from './sim';
import { medal } from './window';

const HW = 330, HH = 330, WALL = [0x9a4a52, 0x6a5a8c, 0x3f7a7e, 0x9a6a4a, 0x5a6aa6, 0x4a7a9a];
export const bakeDormer = (s: Phaser.Scene, F: Fair, l: LevelDef, lit = true): string => bake(s, `dm.${l.id}.${lit ? 'lit' : 'dark'}`, DORMER.w, DORMER.h, (c) => paintDormer(c, F.P, seedOf(l), lit ? 'lit' : 'dark'), 1.8);
/** One house of the night city: four windows, a roof of its own temper. */
function house(c: Ctx, F: Fair, d: District, i: number, s: Save, open: boolean): void {
  const P = F.P, r = rnd(i + 5), x = HW / 2, y = HH - 26, w = 236, h = 150, col = mix(WALL[i], P.snowDeep, open ? 0.12 : 0.45), top = y - h; c.save();
  rect(c, x - w / 2, top, w, h, hgrad(c, x - w / 2, x + w / 2, mix(col, 0x0c0828, 0.5), col, mix(col, 0xcfe0ff, 0.35))); for (let k = 0; k < 7; k++) { c.fillStyle = rgba(mix(col, 0x0c0828, 0.3), 0.3); c.fillRect(x - w / 2, top + 14 + k * 20, w, 2); }
  const trim = mix(P.cream, P.snowDeep, open ? 0.1 : 0.45); rect(c, x - w / 2 - 6, y - 9, w + 12, 12, trim, 3); lace(c, x - w / 2 - 8, top, x + w / 2 + 8, top, 15, trim, 15);
  const red = mix([P.red, 0x7a5a9a, P.teal, 0xb0662a, P.red, 0x3a6aa0][i], P.snowDeep, open ? 0.05 : 0.4), R = hgrad(c, x - w / 2, x + w / 2, mix(red, 0x0c0828, 0.55), red, mix(red, 0xffd8c8, 0.35));
  if (i === 1) for (const q of [-78, -10, 66]) { rect(c, x + q, top - 104 - q * 0.2, 26, 80, hgrad(c, x + q, x + q + 26, 0x4a2a40, 0x9a5a50, 0xb88a90)); rect(c, x + q - 4, top - 110 - q * 0.2, 34, 10, 0x7a4a50, 2); snowLoad(c, r, P, [[x + q - 5, top - 108 - q * 0.2], [x + q + 31, top - 108 - q * 0.2]], () => 10); }
  if (i === 4) { rect(c, x - 26, top - 96, 52, 70, hgrad(c, x - 26, x + 26, mix(trim, 0x2a1840, 0.5), trim, 0xffffff)); c.fillStyle = rgba(0x3a1a3a); c.beginPath(); c.arc(x, top - 66, 15, Math.PI, 0); c.lineTo(x + 15, top - 40); c.lineTo(x - 15, top - 40); c.fill(); c.fillStyle = rgba(P.gold); c.beginPath(); c.arc(x, top - 56, 9, Math.PI, 0); c.lineTo(x + 12, top - 48); c.lineTo(x - 12, top - 48); c.fill(); onion(c, x, top - 96, 30, open ? 0x2f6ab0 : 0x5a6a9a, { stripe: P.gold }); }
  poly(c, [x - w / 2 - 20, top + 3, x - w * 0.3, top - 58, x + w * 0.3, top - 58, x + w / 2 + 20, top + 3], R); roofSnow(c, r, P, [[x - w / 2 - 22, top + 6], [x - w * 0.31, top - 60], [x + w * 0.31, top - 60], [x + w / 2 + 22, top + 6]], 17, 0.25);
  if (i === 0) { c.strokeStyle = rgba(P.goldDeep); c.lineWidth = 11; for (const q of [0, 1]) { c.strokeStyle = rgba(q ? 0xf0b860 : 0x8a4a24); c.lineWidth = q ? 6 : 11; c.beginPath(); c.arc(x - 13, top - 26, 13, 0.6, 5.6); c.stroke(); c.beginPath(); c.arc(x + 13, top - 26, 13, 3.7, 8.7); c.stroke(); } }
  if (i === 2) { c.save(); c.translate(x + 6, top - 125); c.scale(0.62, 0.62); paintCat(c, 'sit'); c.restore(); }
  if (i === 3) { rect(c, x - 2, top - 122, 5, 60, P.goldDeep); poly(c, [x - 34, top - 104, x - 22, top - 124, x + 4, top - 112, x + 22, top - 132, x + 34, top - 128, x + 24, top - 100, x - 8, top - 92], hgrad(c, x - 34, x + 34, P.goldDeep, P.gold, P.goldLit)); }
  if (i === 5) { c.fillStyle = vgrad(c, y + 2, HH, 0x3a56a8, 0x1a2260); c.fillRect(8, y + 2, HW - 16, 24); for (let k = 0; k < 9; k++) glow(c, 26 + k * 34, y + 14, 12, k % 2 ? 0xffb850 : 0x9ad0ff, 0.5, 5); }
  d.levels.forEach((l, k) => { const on = has(s, l.id, 1), wx = x - 84 + k * 56, wy = y - 40; paintWindow(c, P, r, wx, wy, 32, 56, { arch: true, lit: on ? 1 : 0, trim }); if (on) glow(c, wx, wy - 28, 52, 0xffa040, 0.85); });
  if (i !== 5) snowLoad(c, r, P, [[x - w / 2 - 14, y + 5], [x + w / 2 + 14, y + 5]], (k) => 9 + Math.sin(k * 17) * 4); c.restore();
}
export interface MapOpts { d?: number; tt: (k: string, v?: Record<string, string | number>) => string; rows: { top: number; bottom: number; left: number; right: number }; play: (d: number, l: number) => void; sky: () => void; fly: () => void }
/** The night city from above: choose whose window to light next. */
export function buildMap(s: Phaser.Scene, F: Fair, save: Save, o: MapOpts): void {
  const P = F.P, top = o.rows.top + 176, bot = o.rows.bottom - 74, step = Math.min(392, (bot - top) / 3), k = Math.min(1.08, step / 352); let panel: Phaser.GameObjects.Container | null = null, busy = false;
  s.add.image(0, 0, bake(s, 'hills', W, H, (c) => paintHills(c, P, [1, 2, 3].map((q) => top + q * step - 40), H), 1)).setOrigin(0).setDepth(1); lacquerLabel(s, P, W / 2 + 34, o.rows.top + 44, o.tt('title'), { size: 34 }).setDepth(40); text(s, W / 2, o.rows.top + 116, `${o.tt('map.pick')}  ✦ ${medals(save)}/72`, 27).setDepth(40); const cur = firstOpen(save);
  DISTRICTS.forEach((d, i) => { const x = i % 2 ? 540 : 180, y = top + (Math.floor(i / 2) + 1) * step - 36, op = unlocked(save, i); s.time.delayedCall(16 * i, () => {
    const im = s.add.image(x, y, bake(s, `map.${i}`, HW, HH, (c) => house(c, F, d, i, save, op), 1.35)).setOrigin(0.5, 1).setScale(k / 1.35).setDepth(10 + i); im.setInteractive({ useHandCursor: true }); im.on('pointerup', () => { if (panel || busy) return; audio.play('tap'); if (!op) { s.tweens.add({ targets: im, x: x + 6, duration: 50, yoyo: true, repeat: 3 }); hint(o.tt('map.lock', { name: o.tt(`d.${DISTRICTS[i - 1].id}`) })); return; } show(i); });
    const full = d.levels.every((l) => (save.m[l.id] & 7) === 7), lb = lacquerLabel(s, P, x, y + 8, `${o.tt(`d.${d.id}`)}${full ? ' ✦' : ''}`, { size: 23, quiet: !op, minW: 170 }).setDepth(30); if (!op) lb.setAlpha(0.7); if (i === cur && !cleared(save, d)) s.tweens.add({ targets: lb, scale: 1.07, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); if (cleared(save, d)) { const g = s.add.image(x, y - 90 * k, 'glow').setTint(0xffa040).setBlendMode(Phaser.BlendModes.ADD).setDisplaySize(400 * k, 250 * k).setAlpha(0.3).setDepth(9); s.tweens.add({ targets: g, alpha: 0.42, duration: 1500 + i * 130, yoyo: true, repeat: -1 }); } }); });
  let ht: Phaser.GameObjects.Container | null = null; const hint = (t: string) => { ht?.destroy(); const c = (ht = lacquerLabel(s, P, W / 2, H * 0.5, t, { size: 26, quiet: true }).setDepth(1950)); s.tweens.add({ targets: c, alpha: 0, delay: 1700, duration: 400, onComplete: () => { c.destroy(); if (ht === c) ht = null; } }); };
  const free = allLit(save); lacquerButton(s, P, 190, o.rows.bottom - 14, o.tt('map.sky'), () => { if (!panel) o.sky(); }, { quiet: true, minW: 260 }).setDepth(41); const fb = lacquerButton(s, P, 530, o.rows.bottom - 14, o.tt('map.fly'), () => { if (panel) return; if (free) o.fly(); else hint(o.tt('map.flyLock')); }, { minW: 260, quiet: !free }).setDepth(41); if (free) s.tweens.add({ targets: fb, scale: 1.05, duration: 800, yoyo: true, repeat: -1 }); else fb.setAlpha(0.72);
  const show = (i: number): void => {
    const d = DISTRICTS[i], cy = H * 0.48, cx = W / 2; let pick = Math.max(0, d.levels.findIndex((l) => !has(save, l.id, 1))); const shade = s.add.rectangle(cx, H / 2, W, H, P.ink, 0.55).setInteractive(), c = (panel = s.add.container(0, 0).setBlendMode(Phaser.BlendModes.NORMAL).setDepth(1950).setAlpha(0)); c.add([shade, lacquerPanel(s, P, cx, cy, 660, 560), text(s, cx, cy - 222, o.tt(`d.${d.id}`), 40)]); shade.on('pointerup', (p: Phaser.Input.Pointer) => { if (Math.abs(p.x - cx) > 330 || Math.abs(p.y - cy) > 280) { busy = true; panel = null; c.destroy(); s.time.delayedCall(80, () => (busy = false)); } });
    const ring = s.add.graphics(); c.add(ring); const mark = () => ring.clear().fillStyle(P.gold, 0.2).fillRoundedRect(cx - 303 + pick * 152, cy - 176, 150, 296, 22).lineStyle(3, P.goldLit, 1).strokeRoundedRect(cx - 303 + pick * 152, cy - 176, 150, 296, 22); mark();
    d.levels.forEach((l, j) => { const x = cx - 228 + j * 152, b = save.m[l.id] ?? 0, z = s.add.zone(x, cy - 28, 150, 296).setInteractive(); c.add(s.add.image(x, cy + 24, bakeDormer(s, F, l, !!b)).setOrigin(0.5, DORMER.base / DORMER.h).setScale(0.94 / 1.8)); (['gift', 'thrift', l.quiet ? 'quiet' : 'star'] as const).forEach((q, m) => c.add(medal(s, F, x + (m - 1) * 44, cy + 74 + (m === 1 ? 8 : 0), { icon: q, on: !!(b & (1 << m)), label: '' }, 22))); c.add(z); z.on('pointerup', () => { pick = j; audio.play('tap'); mark(); }); });
    c.add(lacquerButton(s, P, cx, cy + 200, o.tt('map.go'), () => o.play(i, pick), { size: 36, minW: 300 })); s.tweens.add({ targets: c, alpha: 1, duration: 200 });
  };
  if (o.d !== undefined) show(o.d); (s as unknown as { pickHouse: (i: number) => [number, number] }).pickHouse = (i) => [i % 2 ? 540 : 180, top + (Math.floor(i / 2) + 1) * step - 36 - 90 * k];
}
