import Phaser from 'phaser';
import { FONT_ROUND, FONT_UI, H, W } from '../../core/style';
import { canvas, rgba, rng, blob } from '../../forest';
import { FOOT, GH } from './folk';
import { GUESTS, guestTex } from './guests';
import { IK, item } from './items';
import type CampfireScene from './Scene';
import { addTex, T } from './tex';

/** The guest book: portraits on birch-bark paper. Who has not come yet is a shadow with a hint about the fire they like. */
export function openBook(s: CampfireScene, fresh: Record<string, boolean>, onClose: () => void, last: boolean): { btn: { x: number; y: number }; cell: (id: string) => { x: number; y: number }; close: () => void } {
  const top = s.ui.top + 88, bot = s.ui.bottom - 78, h = bot - top, cols = 3, rows = Math.ceil(GUESTS.length / cols), storyH = 178, head = 96, ch = (h - storyH - head) / rows, cw = (W - 72) / cols;
  if (!s.textures.exists(T + 'paper')) { const [cv, c] = canvas(W / 2, H / 2); c.scale(0.5, 0.5); const r = rng(8), g = c.createLinearGradient(0, top, W, bot); g.addColorStop(0, '#f8efdc'); g.addColorStop(1, '#e6d2b2'); c.fillStyle = 'rgba(8,6,24,0.5)'; c.beginPath(); c.roundRect(20, top + 10, W - 32, h, 26); c.fill(); c.fillStyle = '#7a3e2c'; c.beginPath(); c.roundRect(12, top - 8, W - 24, h + 16, 30); c.fill(); c.fillStyle = g; c.beginPath(); c.roundRect(22, top, W - 44, h, 22); c.fill(); c.save(); c.clip(); for (let i = 0; i < 90; i++) { c.fillStyle = rgba(r() < 0.5 ? 0x8a6a50 : 0xffffff, 0.1 + r() * 0.12); blob(c, r() * W, top + r() * h, 10 + r() * 60, 1 + r() * 2.4); } c.restore(); addTex(s, 'paper', cv); }
  const all: Phaser.GameObjects.GameObject[] = [], D = 2500, txt = (x: number, y: number, t: string, size: number, col = '#4a3038', font = FONT_UI, w = 0) => { const o = s.add.text(x, y, t, { fontFamily: font, fontSize: `${size}px`, fontStyle: 'bold', color: col, align: 'center', ...(w ? { wordWrap: { width: w } } : {}), lineSpacing: -3 }).setOrigin(0.5).setDepth(D + 3).setScrollFactor(0); all.push(o); return o; };
  const shade = s.add.rectangle(W / 2, H / 2, W, H, 0x060a20, 0.55).setDepth(D).setScrollFactor(0).setInteractive(); all.push(shade, s.add.image(0, 0, T + 'paper').setOrigin(0).setScale(2).setDepth(D + 1).setScrollFactor(0));
  const seen = s.album.seen, n = GUESTS.filter((g) => seen[g.id]).length; txt(W / 2, top + 36, s.tr('book'), 44, '#7a3e2c', '"Marck Script", ' + FONT_ROUND); txt(W / 2, top + 76, s.tr('met', { n, m: GUESTS.length }), 23, '#8a6450');
  const at: Record<string, { x: number; y: number }> = {}, story = txt(W / 2, bot - storyH / 2 - 4, s.tr('book.tap'), 25, '#4a3038', FONT_UI, W - 110), rule = s.add.rectangle(W / 2, bot - storyH + 6, W - 130, 2, 0xb08a68, 0.6).setDepth(D + 2).setScrollFactor(0); all.push(rule); const mark = s.add.graphics().setDepth(D + 1.5).setScrollFactor(0); all.push(mark);
  const pick = (id: string) => { const g = GUESTS.find((q) => q.id === id)!, k = seen[id] ?? 0, p = at[id]; s.snd('cf.page', 0.6); mark.clear().fillStyle(0xffc65e, 0.35).fillRoundedRect(p.x - cw / 2 + 5, p.y - ch / 2 + 3, cw - 10, ch - 6, 16); if (!k) story.setText('?  ' + s.tr('c.' + g.clue)); else { const v = Math.min(3, k) - 1; story.setText(`${s.tr(`s.${id}.${v}`).replace('|', ' ')}\n${s.album.gifts[id] ? '♥ ' + s.tr('g.' + id) : ''}`); } story.setScale(Math.min(1, (storyH - 26) / story.height)); };
  GUESTS.forEach((g, i) => {
    const x = 36 + cw * (i % cols + 0.5) + (i >= cols * (rows - 1) && GUESTS.length % cols ? ((cols - (GUESTS.length % cols)) * cw) / 2 : 0), y = top + head + ch * (Math.floor(i / cols) + 0.5), k = seen[g.id] ?? 0; at[g.id] = { x, y };
    const [, lit] = guestTex(s, g.id), im = s.add.image(x, y + ch / 2 - 40, lit).setOrigin(0.5, FOOT / GH).setScale((ch - 44) / 262 / 1.6).setDepth(D + 2).setScrollFactor(0); all.push(im); if (!k) { im.setTint(0x6a5866).setTintMode(Phaser.TintModes.FILL).setAlpha(0.36); }
    txt(x, y + ch / 2 - 22, k ? s.tr('n.' + g.id) : s.tr('c.' + g.clue), k ? 21 : 17, k ? '#4a3038' : '#9a7a68', FONT_UI, cw - 44); if (k) for (let q = 0; q < 3; q++) all.push(s.add.image(x + cw / 2 - 24, y - ch / 2 + 22 + q * 22, item(s, 'heart')).setScale(IK * 0.5).setTint(q < k ? 0xd8434e : 0xc8ae98).setDepth(D + 3).setScrollFactor(0));
    if (fresh[g.id]) { const b = txt(x - cw / 2 + 40, y - ch / 2 + 20, s.tr('fresh'), 18, '#ffffff'); const bg = s.add.graphics().setDepth(D + 2.5).setScrollFactor(0); bg.fillStyle(0xd8434e, 1).fillRoundedRect(b.x - b.width / 2 - 9, b.y - 13, b.width + 18, 26, 13); all.push(bg); }
    const z = s.add.zone(x, y, cw, ch).setInteractive().setDepth(D + 4).setScrollFactor(0); z.on('pointerup', () => pick(g.id)); all.push(z);
  });
  const first = Object.keys(fresh)[0]; if (first) pick(first); else if (last) story.setText(s.tr('book.none'));
  let shut = false; const close = () => { if (shut) return; shut = true; s.snd('cf.page', 0.7); all.forEach((o) => o.destroy()); onClose(); };
  const by = s.ui.bottom - 34, g = s.add.graphics().setDepth(D + 3).setScrollFactor(0), lab = txt(W / 2, by, s.tr(last ? 'done' : 'close'), 32, '#ffffff'); lab.setDepth(D + 4); g.fillStyle(0x2f6b4f, 1).fillRoundedRect(W / 2 - 140, by - 38, 280, 76, 38).lineStyle(2, 0xffd98a, 0.6).strokeRoundedRect(W / 2 - 140, by - 38, 280, 76, 38); const z = s.add.zone(W / 2, by, 290, 90).setInteractive().setDepth(D + 5).setScrollFactor(0); z.on('pointerup', close); all.push(g, z);
  s.snd('cf.page'); return { btn: { x: W / 2, y: by }, cell: (id) => at[id], close };
}
