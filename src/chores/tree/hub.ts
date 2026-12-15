import Phaser from 'phaser';
import { store } from '../../core/save';
import { D } from '../../scenes/hub/house';
import type { HubLayout } from '../../scenes/hub/layout';
import { BEAD_COLORS, paintTexture, rgba } from './art';
import { HUB_FIR, lightRows, toHub, type Pt } from './geom';
import { itemFor } from './items';

/**
 * The decorated tree in the hub: save.tree drawn on top of the plain fir from src/scenes/hub/house.ts drawTree().
 * Tiny ornaments (own small textures 'tree.hub.*'), strands baked into one canvas texture, topper, and — when the
 * lights are on — a few dozen twinkling colored dots driven by ONE tween.
 */
const HUB_SVG_SCALE = 0.45;
const hubKey = (texture: string) => `tree.hub.${texture}`;

function neededItems(): string[] {
  const t = store.get().tree;
  const ids = new Set(t.ornaments.map((o) => o.itemId));
  if (t.topper) ids.add(t.topper);
  return [...ids];
}

export function hubPreload(scene: Phaser.Scene): void {
  for (const id of neededItems()) {
    const it = itemFor(id);
    if (!it || scene.textures.exists(hubKey(it.texture))) continue;
    scene.load.svg(hubKey(it.texture), it.url, { scale: HUB_SVG_SCALE });
  }
}

export function hubDraw(scene: Phaser.Scene, layout: unknown): void {
  const L = layout as HubLayout;
  const F = L.floorY;
  const t = store.get().tree;
  const z = D.tree;
  const map = (p: Pt) => toHub(F, p.x, p.y);

  // strands (tinsel + beads) baked into one small texture
  if (t.tinsel.length || t.garland.length) {
    const x0 = HUB_FIR.cx - 64, y0 = F - HUB_FIR.top - 4, w = 128, h = HUB_FIR.top + 4;
    paintTexture(scene, 'tree.hub.strands', x0, y0, w, h, 3, (c) => {
      c.lineCap = 'round';
      for (const s of t.tinsel) {
        const pts = s.map(map);
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i];
          c.strokeStyle = rgba(0xe8eef6, 0.85); c.lineWidth = 0.8;
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
          c.strokeStyle = rgba(0xdfe6ef, 0.55); c.lineWidth = 0.4;
          c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(a.x + (i % 2 ? 0.4 : -0.4), a.y + 3 + (i % 3)); c.stroke();
        }
      }
      for (const s of t.garland) {
        const pts = s.map(map);
        pts.forEach((p, i) => {
          if (i % 2) return;
          c.fillStyle = rgba(BEAD_COLORS[(i / 2) % BEAD_COLORS.length]);
          c.beginPath(); c.arc(p.x, p.y, 1.1, 0, Math.PI * 2); c.fill();
        });
      }
    }, true);
    scene.add.image(x0, y0, 'tree.hub.strands').setOrigin(0, 0).setScale(1 / 3).setDepth(z + 1);
  }

  // ornaments
  for (const o of t.ornaments) {
    const it = itemFor(o.itemId);
    if (!it || !scene.textures.exists(hubKey(it.texture))) continue;
    const p = map(o);
    const img = scene.add.image(p.x, p.y, hubKey(it.texture)).setDepth(z + 2);
    // ≈ 13 game units tall
    img.setScale(13 / img.height);
    if (it.mount === 'hang') img.setOrigin(0.5, 0); else img.setOrigin(0.5, 1).setY(p.y + 2);
  }

  // topper on the shoot
  if (t.topper) {
    const it = itemFor(t.topper);
    if (it && scene.textures.exists(hubKey(it.texture))) {
      const img = scene.add.image(HUB_FIR.cx, F - HUB_FIR.top + 10, hubKey(it.texture)).setOrigin(0.5, 1).setDepth(z + 3);
      img.setScale(24 / img.height);
      if (t.lightsOn) scene.add.image(img.x, img.y - 12, 'glow').setTint(0xffd27a).setBlendMode(Phaser.BlendModes.ADD).setScale(0.3).setAlpha(0.7).setDepth(z + 3);
    }
  }

  // lights: dots + soft glows, one tween drives a slow chase
  if (t.lightsOn) {
    const colors = [0xff5a5f, 0xffcf4a, 0x5fd38a, 0x5aa8ff, 0xff8ad8, 0xffa24a];
    const lights: { dot: Phaser.GameObjects.Image; glow: Phaser.GameObjects.Image }[] = [];
    let i = 0;
    for (const row of lightRows()) {
      row.forEach((p, k) => {
        if (k % 2) return;
        const q = map(p);
        const col = colors[i++ % colors.length];
        const glow = scene.add.image(q.x, q.y, 'glow').setTint(col).setBlendMode(Phaser.BlendModes.ADD).setScale(0.15).setAlpha(0.7).setDepth(z + 4);
        const dot = scene.add.image(q.x, q.y, 'dot').setTint(col).setScale(0.12).setDepth(z + 4);
        lights.push({ dot, glow });
      });
    }
    scene.add.image(HUB_FIR.cx, F - 110, 'glow').setTint(0xffc06a).setBlendMode(Phaser.BlendModes.ADD).setScale(1.3, 1.9).setAlpha(0.22).setDepth(z - 1);
    const st = { t: 0 };
    scene.tweens.add({
      targets: st, t: Math.PI * 2, duration: 4000, repeat: -1,
      onUpdate: () => lights.forEach((l, k) => {
        const c = 0.5 + 0.5 * Math.sin(st.t * 2 - k * 0.7);
        l.glow.setAlpha(0.45 + 0.55 * c);
        l.dot.setAlpha(0.65 + 0.35 * c);
      }),
    });
  }
}
