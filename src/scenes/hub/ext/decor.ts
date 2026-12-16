import Phaser from 'phaser';
import { phase as clockPhase } from '../../../core/clock';
import { store } from '../../../core/save';
import { FOCAL, PALETTES, lerpColor } from '../../../core/style';
import { FLAG_COLORS, HUB_SPRITES, svgUrl } from '../../shop/decorArt';
import { D } from '../house';
import type { HubLayout } from '../layout';
import { bake, EXTERIOR_TINT, poly, type G } from '../paint';
import { yardDepth } from '../yard';

/**
 * Hub extension: draws every OWNED + ENABLED decor item (save.decor) at a position computed from the
 * HubLayout (per-id placement), with a little ambient life (twinkling lights, hopping titmice, a curious pup).
 */

const BULB_COLORS = [0xf2c14e, 0xe8505b, 0x56b6e0, 0x79c56d];
const spriteKey = (name: string) => `decor.hub.${name}`;
/** Hub sprites are rasterized at 2× their display width. */
const SPRITE_W: Record<string, number> = { wreath: 30, lantern: 30, feeder: 64, tit: 24, doghouse: 96, pup: 37, sled: 80, atticStar: 30 };
const NEEDS: Record<string, string[]> = {
  'decor.wreath': ['wreath'],
  'decor.lantern': ['lantern'],
  'decor.feeder': ['feeder', 'tit'],
  'decor.doghouse': ['doghouse', 'pup'],
  'decor.sled': ['sled'],
  'decor.atticStar': ['atticStar'],
};

function enabled(): string[] {
  const s = store.get();
  return s.decor.filter((id) => s.owned.includes(id));
}

function preload(scene: Phaser.Scene): void {
  const names = new Set(enabled().flatMap((id) => NEEDS[id] ?? []));
  for (const n of names) {
    const key = spriteKey(n);
    if (scene.textures.exists(key)) continue;
    const sp = HUB_SPRITES[n];
    const w = SPRITE_W[n] * 2;
    scene.load.svg(key, svgUrl(sp.svg()), { width: w, height: Math.round((w * sp.h) / sp.w) });
  }
}

/** A tiny white bulb (tinted per color) — generated once. */
function bulbTexture(scene: Phaser.Scene): string {
  const key = 'decor.bulb';
  if (!scene.textures.exists(key)) {
    const g = scene.make.graphics({}, false);
    g.fillStyle(0x3c4458, 1).fillRoundedRect(4, 0, 6, 5, 1.5);
    g.fillStyle(0xffffff, 1).fillEllipse(7, 11, 10, 14);
    g.generateTexture(key, 14, 19);
    g.destroy();
  }
  return key;
}

interface Ctx { scene: Phaser.Scene; L: HubLayout; ph: ReturnType<typeof clockPhase>; tint: number; glow: number }

function sprite(c: Ctx, name: string, x: number, y: number, depth: number, ox = 0.5, oy = 1, tinted = true): Phaser.GameObjects.Image {
  const key = spriteKey(name);
  const img = c.scene.add.image(x, y, key).setOrigin(ox, oy).setScale(0.5).setDepth(depth);
  if (tinted) img.setTint(c.tint);
  return img;
}

function glowAt(c: Ctx, x: number, y: number, scale: number, alpha: number, depth: number, color: number = FOCAL.warmWindow): Phaser.GameObjects.Image {
  return c.scene.add.image(x, y, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD)
    .setScale(scale).setAlpha(alpha * c.glow).setDepth(depth);
}

/** String of bulbs: positions → bulbs + glows, twinkling in 3 alternating groups. */
function bulbString(c: Ctx, pts: { x: number; y: number }[], depth: number, scale = 0.7, glowScale = 0.2): void {
  const tex = bulbTexture(c.scene);
  const bulbs: Phaser.GameObjects.Image[][] = [[], [], []];
  const glows: Phaser.GameObjects.Image[][] = [[], [], []];
  const ga = Math.max(0.3, c.glow);
  pts.forEach((p, i) => {
    const color = BULB_COLORS[i % BULB_COLORS.length];
    glows[i % 3].push(c.scene.add.image(p.x, p.y + 6 * scale, 'glow').setTint(color).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(glowScale).setAlpha(ga).setDepth(depth - 0.01));
    bulbs[i % 3].push(c.scene.add.image(p.x, p.y, tex).setOrigin(0.5, 0.1).setScale(scale * 0.5).setTint(color).setDepth(depth));
  });
  for (let i = 0; i < 3; i++) {
    const common = { duration: 1100, delay: i * 520, yoyo: true, repeat: -1, hold: 300, ease: 'Sine.easeInOut' };
    if (bulbs[i].length) c.scene.tweens.add({ targets: bulbs[i], alpha: { from: 1, to: 0.55 }, ...common });
    if (glows[i].length) c.scene.tweens.add({ targets: glows[i], alpha: { from: ga, to: ga * 0.25 }, ...common });
  }
}

// ---------------------------------------------------------------- per-item placement
const PLACERS: Record<string, (c: Ctx) => void> = {
  'decor.roofLights': (c) => {
    const { L } = c;
    const C = L.ceilY, P = L.peakY, cx = (L.houseX0 + L.houseX1) / 2;
    const eaveL = cx - 300, eaveR = cx + 300, eaveY = C + 6;
    const slope = (x: number) => (x <= cx ? eaveY + ((P - eaveY) * (x - eaveL)) / (cx - eaveL) : eaveY + ((P - eaveY) * (eaveR - x)) / (eaveR - cx));
    const pts: { x: number; y: number }[] = [];
    const xs: number[] = [];
    for (let i = 1; i <= 12; i++) { xs.push(cx - (i * 300) / 12.6); xs.push(cx + (i * 300) / 12.6); }
    xs.sort((a, b) => a - b);
    for (const x of xs) pts.push({ x, y: slope(x) + 33 });
    // the wire: soft sags between bulbs (baked)
    const top = P + 20, bottom = eaveY + 50;
    bake(c.scene, `decor.roofWire.${L.h}`, 0, top, 720, bottom - top, (g: G) => {
      g.lineStyle(1.6, 0x2c3445, 1);
      for (const side of [-1, 1]) {
        const run = pts.filter((p) => (side < 0 ? p.x < cx : p.x > cx)).sort((a, b) => a.x - b.x);
        g.beginPath();
        run.forEach((p, i) => {
          if (i === 0) { g.moveTo(p.x, p.y + 1); return; }
          const q = run[i - 1];
          const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2 + 5;
          for (let k = 1; k <= 6; k++) {
            const t = k / 6;
            const x = (1 - t) * (1 - t) * q.x + 2 * (1 - t) * t * mx + t * t * p.x;
            const y = (1 - t) * (1 - t) * (q.y + 1) + 2 * (1 - t) * t * my + t * t * (p.y + 1);
            g.lineTo(x, y);
          }
        });
        g.strokePath();
      }
    }).setDepth(D.shell + 1).setTint(c.tint);
    bulbString(c, pts, D.shellGlow + 2, 0.75, 0.22);
  },

  'decor.icicles': (c) => {
    const F = c.L.floorY;
    const x0 = 566, x1 = 716;
    const edge = (x: number) => F - 180 + ((x - 562) * 18) / 156 + 1;
    const tips: { x: number; y: number }[] = [];
    bake(c.scene, `decor.icicles.${c.L.h}`, x0 - 6, F - 184, x1 - x0 + 12, 50, (g: G) => {
      g.lineStyle(1.4, 0x3c4458, 1);
      g.lineBetween(x0 - 4, edge(x0 - 4), x1 + 4, edge(x1 + 4));
      for (let x = x0, i = 0; x <= x1; x += 9, i++) {
        const y = edge(x);
        const len = 10 + ((i * 7) % 4) * 5;
        poly(g, [x - 3, y, x + 3, y, x, y + len], 0xd6efff);
        poly(g, [x - 2, y, x - 0.4, y, x - 0.6, y + len * 0.7], 0xffffff);
        if (i % 2 === 0) tips.push({ x, y: y + len * 0.55 });
      }
    }).setDepth(D.shell + 1);
    const sparks = tips.map((p) => c.scene.add.image(p.x, p.y, 'glow').setTint(0xbfe6ff).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(0.16, 0.28).setAlpha(Math.max(0.35, c.glow)).setDepth(D.shellGlow + 1));
    sparks.forEach((s, i) => c.scene.tweens.add({
      targets: s, alpha: { from: Math.max(0.35, c.glow), to: 0.1 }, duration: 900 + (i % 3) * 260, delay: i * 170,
      yoyo: true, repeat: -1, ease: 'Sine.easeInOut',
    }));
  },

  'decor.wreath': (c) => {
    sprite(c, 'wreath', 632, c.L.floorY - 58, D.shell + 2);
  },

  'decor.atticStar': (c) => {
    const cx = (c.L.houseX0 + c.L.houseX1) / 2, ay = c.L.ceilY - 104;
    const g = glowAt(c, cx, ay + 16, 0.6, 0.9, D.shellGlow + 1, 0xffb070);
    g.setAlpha(Math.max(0.35, g.alpha));
    const star = sprite(c, 'atticStar', cx, ay - 4, D.shellGlow + 2, 0.5, 0, false);
    c.scene.tweens.add({ targets: star, angle: { from: -4, to: 4 }, duration: 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    c.scene.tweens.add({ targets: g, alpha: g.alpha * 0.6, duration: 1700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  },

  'decor.flags': (c) => {
    const C = c.L.ceilY;
    const x0 = 340, x1 = 552, y = C + 10;
    bake(c.scene, `decor.flags.${c.L.h}`, x0 - 4, y - 4, x1 - x0 + 8, 52, (g: G) => {
      const sag = (a: number, b: number, off: number) => {
        g.lineStyle(1.4, 0x7a5a44, 1);
        g.beginPath();
        for (let k = 0; k <= 16; k++) { const t = k / 16; g.lineTo(a + (b - a) * t, y + 16 * 4 * t * (1 - t)); }
        g.strokePath();
        const n = 6;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const x = a + (b - a) * t, yy = y + 16 * 4 * t * (1 - t);
          const col = Phaser.Display.Color.HexStringToColor(FLAG_COLORS[(i + off) % FLAG_COLORS.length]).color;
          poly(g, [x - 6, yy, x + 6, yy, x, yy + 14], col);
          poly(g, [x - 6, yy, x - 1, yy, x - 0.5, yy + 10], 0xffffff, 0.25);
        }
      };
      sag(x0, (x0 + x1) / 2, 0);
      sag((x0 + x1) / 2, x1, 3);
    }).setDepth(D.furniture + 5);
  },

  'decor.lantern': (c) => {
    // normally on the left gate post; on short screens the snow fort sits right behind that post,
    // so the lantern stands in the snow just outside the gate instead
    const fort = c.L.rects.snowball;
    const tight = !!fort && c.L.fenceY - 122 < fort.y + fort.h - 10; // lantern top vs the fort's base
    const px = tight ? c.L.gateX - 70 : c.L.gateX - 52;
    const top = tight ? c.L.fenceY + 40 : c.L.fenceY - 86;
    const depth = yardDepth(c.L, tight ? top : c.L.fenceY) + 1;
    const g = glowAt(c, px, top - 16, 0.55, 0.9, depth + 0.1);
    g.setAlpha(Math.max(0.3, g.alpha));
    sprite(c, 'lantern', px, top, depth, 0.5, 0.94, false).setTint(lerpColor(0xffffff, c.tint, 0.5));
    c.scene.tweens.add({ targets: g, alpha: g.alpha * 0.75, scale: 0.5, duration: 260, yoyo: true, repeat: -1, repeatDelay: 900, ease: 'Sine.easeInOut' });
  },

  'decor.feeder': (c) => {
    const { L, scene } = c;
    const fx = 206, base = L.fenceY - 14;
    const depth = yardDepth(L, L.fenceY) + 1;
    sprite(c, 'feeder', fx, base, depth);
    const trayY = base - (100 - 61) * (SPRITE_W.feeder / 100);
    const tit1 = sprite(c, 'tit', fx + 10, trayY + 1, depth + 0.2, 0.5, 0.95);
    const tit2 = sprite(c, 'tit', fx + 52, L.fenceY - 54, depth + 0.2, 0.5, 0.95);
    tit2.setFlipX(true);
    // bird 1: pecks seeds, turns around now and then
    const peck = () => {
      if (!tit1.active) return;
      scene.tweens.add({ targets: tit1, angle: tit1.flipX ? -24 : 24, duration: 110, yoyo: true, repeat: Phaser.Math.Between(1, 3) });
      if (Math.random() < 0.35) tit1.setFlipX(!tit1.flipX);
      scene.time.delayedCall(Phaser.Math.Between(1200, 2600), peck);
    };
    // bird 2: hops along the picket tops, sometimes visits the feeder roof edge
    const spots = [fx + 52, fx + 74, fx + 96, fx + 30];
    const hop = () => {
      if (!tit2.active) return;
      const nx = Phaser.Math.RND.pick(spots.filter((s) => Math.abs(s - tit2.x) > 4));
      tit2.setFlipX(nx < tit2.x);
      const sy = tit2.y;
      scene.tweens.add({ targets: tit2, x: nx, duration: 320, ease: 'Sine.easeInOut' });
      scene.tweens.add({ targets: tit2, y: sy - 14, duration: 160, yoyo: true, ease: 'Sine.easeOut' });
      scene.time.delayedCall(Phaser.Math.Between(1800, 4200), hop);
    };
    scene.time.delayedCall(900, peck);
    scene.time.delayedCall(2200, hop);
  },

  'decor.doghouse': (c) => {
    const { L, scene } = c;
    const Y = (f: number) => L.groundY + L.yardH * f;
    // short screens: a touch smaller and further left so the roof clears the shovel's snow pile
    const tight = L.h < 1250;
    const x = tight ? 582 : 594, base = Math.min(Y(0.5), L.fenceY - (tight ? 40 : 50));
    const depth = yardDepth(L, base);
    const house = sprite(c, 'doghouse', x, base, depth);
    if (tight) house.setScale(0.45);
    const k = house.displayWidth / 130;
    const left = x - house.displayWidth / 2, top = base - house.displayHeight;
    const pup = sprite(c, 'pup', left + 65 * k, top + 106 * k, depth + 0.1, 0.5, 1);
    if (tight) pup.setScale(0.45);
    // curious head tilts + a little peek bob
    const tilt = () => {
      if (!pup.active) return;
      const a = Phaser.Math.RND.pick([-12, 10, -7]);
      scene.tweens.add({ targets: pup, angle: a, duration: 280, ease: 'Back.easeOut', yoyo: true, hold: Phaser.Math.Between(500, 1100) });
      if (Math.random() < 0.4) scene.tweens.add({ targets: pup, y: pup.y - 3, duration: 160, yoyo: true, repeat: 1 });
      scene.time.delayedCall(Phaser.Math.Between(2600, 5200), tilt);
    };
    scene.time.delayedCall(1400, tilt);
  },

  'decor.sled': (c) => {
    const base = c.L.groundY + 46;
    sprite(c, 'sled', 536, base, yardDepth(c.L, base));
  },

  'decor.firLights': (c) => {
    const firs: [number, number, number, number][] = [
      [30, c.L.fenceY - 2, 1.25, yardDepth(c.L, c.L.fenceY - 4)],
      [692, c.L.fenceY + 10, 1.05, yardDepth(c.L, c.L.fenceY + 8)],
    ];
    for (const [cx, by, s, d] of firs) {
      const pts: { x: number; y: number }[] = [];
      const tiers: [number, number][] = [[0, 60], [-30, 46], [-56, 30]];
      tiers.forEach(([dy, w], ti) => {
        const y = by - 10 * s + dy * s;
        const n = 4 - ti;
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          pts.push({ x: cx - (w / 2) * s + 7 * s + t * (w - 14) * s, y: y - 9 * s - Math.sin(t * Math.PI) * 3 * s });
        }
      });
      bulbString(c, pts, d + 0.3, 0.55, 0.16);
      // little gold star on the tip
      const star = c.scene.add.image(cx, by - 96 * s, 'star').setScale(0.24 * s).setTint(FOCAL.gold).setDepth(d + 0.4);
      const sg = glowAt(c, cx, by - 96 * s, 0.25, 0.8, d + 0.35, FOCAL.gold);
      sg.setAlpha(Math.max(0.25, sg.alpha));
      c.scene.tweens.add({ targets: star, angle: { from: -6, to: 6 }, duration: 2000, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  },
};

function draw(scene: Phaser.Scene, L: HubLayout): void {
  const ids = enabled();
  if (!ids.length) return;
  const ph = clockPhase();
  const c: Ctx = { scene, L, ph, tint: EXTERIOR_TINT[ph], glow: PALETTES[ph].windowGlow };
  for (const id of ids) {
    const place = PLACERS[id];
    if (!place) continue;
    if ((NEEDS[id] ?? []).some((n) => !scene.textures.exists(spriteKey(n)))) { console.warn('[decor] missing texture for', id); continue; }
    try { place(c); } catch (e) { console.warn('[decor] failed', id, e); }
  }
}

/** Ids with a hub placement (for tests / the shop). */
export const PLACED_IDS = Object.keys(PLACERS);

export default { preload, draw };
