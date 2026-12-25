import Phaser from 'phaser';
import { audio } from '../../core/audio';
import { H, W } from '../../core/style';
import { flourish, flurry, hgrad, mix, rect, rgba, say, snowLoad, rnd, type Fair } from '../../fair';
import { CHILDREN, GIFT, ROOM, bake, frostAtlas, paintCat, paintChild, paintGift, paintRoom } from './art';
import { text } from './hud';

const N = Phaser.BlendModes.NORMAL, BW = 580, BH = 660, PX = 60, PY = 84;
/** the frame of a child's window with the room behind it */
export function windowTex(s: Phaser.Scene, F: Fair, seed: number): string {
  return bake(s, `room.${seed}`, BW, BH, (c) => { const P = F.P, { w, h } = ROOM, arch = (e: number) => { c.beginPath(); c.moveTo(PX - e, PY + h + e); c.lineTo(PX - e, PY + 120); c.bezierCurveTo(PX - e, PY - 70 - e, PX + w + e, PY - 70 - e, PX + w + e, PY + 120); c.lineTo(PX + w + e, PY + h + e); c.closePath(); };
    arch(34); c.fillStyle = hgrad(c, 0, BW, P.redDeep, P.red, mix(P.red, 0xffd0b0, 0.3)); c.fill(); arch(26); c.strokeStyle = rgba(P.gold); c.lineWidth = 4; c.stroke(); arch(10); c.fillStyle = hgrad(c, 0, BW, mix(P.cream, 0x7a4a5a, 0.4), P.cream, 0xffffff); c.fill(); c.save(); arch(0); c.clip(); c.translate(PX, PY); c.save(); c.translate(0, -57); paintRoom(c, P, seed); c.restore(); paintRoom(c, P, seed); c.restore();
    c.strokeStyle = 'rgba(40,10,40,0.35)'; c.lineWidth = 8; arch(0); c.stroke(); flourish(c, P, BW / 2, PY - 48, 1.1); flourish(c, P, BW / 2, PY - 48, 1.1, true); rect(c, 8, PY + h - 6, BW - 16, 34, hgrad(c, 0, BW, mix(P.cream, 0x7a4a5a, 0.4), P.cream, 0xffffff), 8); snowLoad(c, rnd(seed), P, [[6, PY + h + 14], [BW - 6, PY + h + 14]], (k) => 20 + Math.sin(k * 14) * 5); rect(c, 26, PY + h + 28, BW - 52, 30, hgrad(c, 0, BW, P.redDeep, P.red, P.redDeep), 12); c.strokeStyle = rgba(P.gold); c.lineWidth = 3; c.beginPath(); c.moveTo(44, PY + h + 44); c.lineTo(BW - 44, PY + h + 44); c.stroke();
  }, 1.25);
}
export const childTex = (s: Phaser.Scene, i: number, arms: 0 | 1 | 2): string => bake(s, `kid.${i % CHILDREN.length}.${arms}`, 240, 280, (c) => paintChild(c, CHILDREN[i % CHILDREN.length], arms), 1.3);
export interface Medal { icon: 'gift' | 'thrift' | 'star' | 'quiet'; on: boolean; label: string }
/** a round lacquer medal; the same three everywhere: delivered, thrifty, star or quiet */
export function medal(s: Phaser.Scene, F: Fair, x: number, y: number, m: Medal, r = 40): Phaser.GameObjects.Container {
  const g = s.add.graphics(), P = F.P; g.fillStyle(P.ink, 0.4).fillCircle(1, 4, r).fillStyle(m.on ? P.redDeep : 0x2a2248, 1).fillCircle(0, 0, r).lineStyle(r * 0.09, m.on ? P.goldLit : 0x6a5f92, 1).strokeCircle(0, 0, r * 0.93); const k = r / 40;
  const im = m.icon === 'thrift' ? s.add.image(0, 0, frostAtlas(s), 'flower').setScale(0.35 * k) : m.icon === 'star' ? s.add.image(0, 0, 'star').setTint(0xffd860).setScale(0.62 * k) : m.icon === 'quiet' ? s.add.image(0, 12 * k, bake(s, 'cat.sleep', 130, 100, (c) => paintCat(c, 'sleep'), 1.4)).setOrigin(0.5, 0.78).setScale(0.36 * k) : s.add.image(0, 19 * k, bake(s, 'gift.box0', GIFT.w, GIFT.h, (c) => paintGift(c, P, 'box', 0), 1.4)).setOrigin(0.5, GIFT.y / GIFT.h).setScale(0.46 * k);
  if (!m.on) im.setAlpha(0.28); return s.add.container(x, y, [g, im]).setBlendMode(N);
}
/** The warm half-minute: a child finds the present. Calls `done` on a tap or by itself. */
export function giftScene(s: Phaser.Scene, F: Fair, o: { seed: number; gift: string; line: string; tap: string; medals: Medal[]; from: { x: number; y: number }; quote: () => void; done: () => void }): void {
  const cx = W / 2, cy = H * 0.41, k = Math.min(1, (H - 330) / 900), all: Phaser.GameObjects.GameObject[] = [], put = <T extends Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.ScrollFactor & Phaser.GameObjects.Components.Depth>(q: T, d: number): T => { q.setScrollFactor(0).setDepth(d); all.push(q); return q; };
  const shade = put(s.add.rectangle(cx, H / 2, W, H, F.P.ink, 0).setInteractive(), 1930), sill = cy + (PY + ROOM.h - BH / 2) * k, room = put(s.add.image(cx, cy, windowTex(s, F, o.seed)).setScale(0.2 * k).setAlpha(0), 1932), glow = put(s.add.image(cx, cy, 'glow').setTint(0xffb050).setDisplaySize(1300 * k, 1400 * k).setAlpha(0).setBlendMode(Phaser.BlendModes.ADD), 1931); s.tweens.add({ targets: shade, fillAlpha: 0.62, duration: 420 }); s.tweens.add({ targets: glow, alpha: 0.4, duration: 700 }); s.tweens.add({ targets: room, scale: k / 1.25, alpha: 1, duration: 520, ease: 'Back.easeOut' });
  const kid = put(s.add.image(cx - 70 * k, sill + 60, childTex(s, o.seed, 0)).setOrigin(0.5, 262 / 280).setScale(k * 1.12 / 1.3).setAlpha(0), 1933), box = put(s.add.image(o.from.x, o.from.y, o.gift).setOrigin(0.5, GIFT.y / GIFT.h).setScale(0.4), 1936); childTex(s, o.seed, 1); childTex(s, o.seed, 2);
  const front = put(s.add.image(cx, cy, windowTex(s, F, o.seed)).setScale(k / 1.25).setAlpha(0).setCrop(0, (PY + ROOM.h - 8) * 1.25, BW * 1.25, 120), 1934); s.tweens.add({ targets: front, alpha: 1, delay: 420, duration: 120 });
  s.tweens.add({ targets: box, x: cx + 96 * k, y: sill + 4, scale: 1.35 * k / 1.4 * 1.2, delay: 300, duration: 700, ease: 'Cubic.easeInOut', onComplete: () => { audio.play('thud', { volume: 0.4, pitch: 1.4 }); s.tweens.add({ targets: box, scaleY: box.scaleY * 0.88, duration: 90, yoyo: true }); } });
  s.tweens.add({ targets: kid, y: sill + 4, alpha: 1, delay: 950, duration: 380, ease: 'Back.easeOut' }); const later = (ms: number, f: () => void) => { ev.push(s.time.delayedCall(ms, f)); }, ev: Phaser.Time.TimerEvent[] = [];
  later(1450, () => { kid.setTexture(childTex(s, o.seed, 1)); audio.play('giggle', { volume: 0.6 }); audio.play('mz.voice', { pitch: 1.35, volume: 0.8 }); s.tweens.add({ targets: kid, y: sill - 18, duration: 170, yoyo: true, repeat: 2, ease: 'Sine.easeOut' }); const b = say(s, F.P, s.cameras.main.scrollX + cx - 60 * k, cy - 90 * k, o.line, 2500, 1940, [s.cameras.main.scrollX, s.cameras.main.scrollX + W]); all.push(b); flurry(s, s.cameras.main.scrollX + cx, cy, [0xffe08a, 0xffa0a0, 0xbfe4ff], 18, 1937, 230); });
  later(2900, () => { kid.setTexture(childTex(s, o.seed, 2)); o.quote(); });
  const my = Math.min(sill + 150, H - 190); o.medals.forEach((m, i) => later(1500 + i * 330, () => { const x = cx + (i - 1) * 200, c = put(medal(s, F, x, my, m, 46), 1938).setScale(0.1), t = put(text(s, x, my + 74, m.label, 23, m.on ? '#fff1d6' : '#a79ccb', 168), 1938).setAlpha(0); s.tweens.add({ targets: c, scale: 1, duration: 360, ease: 'Back.easeOut' }); s.tweens.add({ targets: t, alpha: 1, duration: 300 }); if (m.on) { audio.play('star', { pitch: 0.9 + i * 0.16, volume: 0.6 }); flurry(s, s.cameras.main.scrollX + x, my, [0xffe08a, 0xffffff], 8, 1939, 120); } }));
  let ended = false; const end = () => { if (ended) return; ended = true; ev.forEach((e) => e.remove()); shade.disableInteractive(); s.tweens.killTweensOf(all); s.tweens.add({ targets: all.filter((q) => q.active), alpha: 0, duration: 300, onComplete: () => { all.forEach((q) => q.destroy()); const key = `moroz.room.${o.seed}`; if (s.textures.exists(key)) s.textures.remove(key); } }); o.done(); };
  s.time.delayedCall(1700, () => shade.on('pointerdown', end)); later(5600, end);
}
