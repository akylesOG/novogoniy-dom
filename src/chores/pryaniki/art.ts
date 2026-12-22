import { FOCAL, lerpColor } from '../../core/style';
import { darker, ell, fill, lighter, paint, paintBoard, paintBowl, paintPin, rgba, rng, rr, type Ctx } from '../pelmeni/kit';
import { ICING, SHAPES, SPRINKLE, dec, type Cookie, type ShapeId } from './shapes';

/** Baked (1×) textures for the pryaniki chore + the cookie/icing painter shared with the hub. */
export const DOUGH_RAW = 0xe4c08a;
const GOLD = 0xcd8a45;
const DARK = 0xa0602a;

/** Cookie color for a bake level (0 raw … 0.9 golden … 1.25 a bit darker). */
export function bakeColor(p: number): number {
  return p <= 0.9 ? lerpColor(DOUGH_RAW, GOLD, Math.max(0, p) / 0.9) : lerpColor(GOLD, DARK, Math.min(1, (p - 0.9) / 0.35));
}

/** Path of a shape scaled to radius R around (cx, cy). */
export function shapePath(c: Ctx, id: ShapeId, cx: number, cy: number, R: number): void {
  const pts = SHAPES[id];
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(cx + x * R, cy + y * R) : c.moveTo(cx + x * R, cy + y * R)));
  c.closePath();
}

/** A baked cookie: rounded (fill + same-colour round-join stroke), soft shadow edge, highlight. */
export function paintCookieBody(c: Ctx, id: ShapeId, cx: number, cy: number, R: number, col: number): void {
  const k = R / 160;
  c.lineJoin = 'round';
  shapePath(c, id, cx, cy + 7 * k, R);
  c.fillStyle = rgba(darker(col, 0.3)); c.fill();
  c.lineWidth = 16 * k; c.strokeStyle = rgba(darker(col, 0.3)); c.stroke();
  shapePath(c, id, cx, cy, R);
  c.fillStyle = rgba(col); c.fill();
  c.lineWidth = 16 * k; c.strokeStyle = rgba(col); c.stroke();
  // baked look: lighter domed top, deeper brown at the edge, warm light from the top-left
  c.save();
  shapePath(c, id, cx, cy, R); c.clip();
  shapePath(c, id, cx - 3 * k, cy - 6 * k, R * 0.9);
  c.fillStyle = rgba(lighter(col, 0.14)); c.fill();
  const rg = c.createRadialGradient(cx - R * 0.25, cy - R * 0.3, R * 0.1, cx, cy, R * 1.08);
  rg.addColorStop(0, 'rgba(255,226,170,0.34)'); rg.addColorStop(0.55, 'rgba(255,226,170,0)');
  rg.addColorStop(0.85, rgba(darker(col, 0.5), 0.25)); rg.addColorStop(1, rgba(darker(col, 0.65), 0.55));
  c.fillStyle = rg; c.fillRect(cx - R * 1.3, cy - R * 1.3, R * 2.6, R * 2.6);
  shapePath(c, id, cx, cy, R * 0.97); c.lineWidth = 3 * k; c.strokeStyle = rgba(0xffe6b0, 0.3); c.stroke();
  c.restore();
  // a few tiny pores
  const r = rng(id.length * 7 + 3);
  for (let i = 0; i < 18; i++) {
    const x = (r() * 2 - 1) * 0.7, y = (r() * 2 - 1) * 0.7;
    ell(c, cx + x * R, cy + y * R, 2.2 * k, 1.6 * k); fill(c, darker(col, 0.12), 0.5);
  }
}

/** Icing, sprinkles and dragées of a cookie, painted around (cx, cy) at radius R. */
export function paintDeco(c: Ctx, ck: Cookie, cx: number, cy: number, R: number): void {
  const k = R / 160;
  const X = (v: number) => cx + dec(v) * R, Y = (v: number) => cy + dec(v) * R;
  c.lineCap = 'round'; c.lineJoin = 'round';
  const strokes = (dx: number, dy: number, w: number, col: (ci: number) => string) => {
    for (const s of ck.i) {
      const ci = s[0] ?? 0;
      if (s.length < 3) continue;
      c.strokeStyle = col(ci); c.fillStyle = col(ci);
      if (s.length <= 4) { ell(c, X(s[1]) + dx, Y(s[2]) + dy, w * 0.75, w * 0.75); c.fill(); continue; }
      // smoothed line: quadratic curves through segment midpoints
      c.beginPath(); c.moveTo(X(s[1]) + dx, Y(s[2]) + dy);
      let i = 3;
      for (; i + 3 < s.length; i += 2) {
        const mx = (X(s[i]) + X(s[i + 2])) / 2 + dx, my = (Y(s[i + 1]) + Y(s[i + 3])) / 2 + dy;
        c.quadraticCurveTo(X(s[i]) + dx, Y(s[i + 1]) + dy, mx, my);
      }
      c.lineTo(X(s[s.length - 2]) + dx, Y(s[s.length - 1]) + dy);
      c.lineWidth = w; c.stroke();
    }
  };
  const w = 15 * k;
  // everything icing is clipped to the cookie silhouette: going over the edge is harmless
  c.save();
  shapePath(c, ck.s, cx, cy, R * 1.02); c.clip();
  if (ck.f !== undefined) {
    const fc = ICING[ck.f] ?? ICING[0];
    shapePath(c, ck.s, cx, cy + 2 * k, R * 1.02); c.fillStyle = rgba(darker(fc, 0.3), 0.6); c.fill();
    shapePath(c, ck.s, cx, cy, R * 1.02); c.fillStyle = rgba(fc); c.fill();
    shapePath(c, ck.s, cx, cy, R * 0.99); c.lineWidth = 12 * k; c.strokeStyle = rgba(darker(fc, 0.2), 0.4); c.stroke();
    shapePath(c, ck.s, cx - 5 * k, cy - 7 * k, R * 0.82); c.lineWidth = 7 * k; c.strokeStyle = rgba(0xffffff, 0.3); c.stroke();
    const gl = c.createLinearGradient(cx - R * 0.6, cy - R * 0.8, cx + R * 0.2, cy + R * 0.1);
    gl.addColorStop(0, 'rgba(255,255,255,0.4)'); gl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gl; c.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  strokes(0, 3 * k, w + 2 * k, (ci) => rgba(darker(ICING[ci] ?? ICING[0], 0.35), 0.45));
  strokes(0, 0, w, (ci) => rgba(ICING[ci] ?? ICING[0]));
  strokes(1 * k, 2.4 * k, w * 0.5, (ci) => rgba(darker(ICING[ci] ?? ICING[0], 0.18), 0.35));
  strokes(-2 * k, -3 * k, w * 0.36, () => rgba(0xffffff, 0.85));
  c.restore();
  // sprinkles: little sticks
  for (let i = 0; i + 2 < ck.sp.length; i += 3) {
    const x = X(ck.sp[i]), y = Y(ck.sp[i + 1]), col = SPRINKLE[ck.sp[i + 2] % SPRINKLE.length];
    const a = ((ck.sp[i] * 37 + ck.sp[i + 1] * 17) % 314) / 100;
    c.save(); c.translate(x, y); c.rotate(a);
    rr(c, -6 * k, -2 * k + 1 * k, 12 * k, 4.4 * k, 2.2 * k); fill(c, darker(col, 0.4), 0.5);
    rr(c, -6 * k, -2.2 * k, 12 * k, 4.4 * k, 2.2 * k); fill(c, col);
    c.restore();
  }
  // silver dragées
  for (let i = 0; i + 1 < ck.d.length; i += 2) {
    const x = X(ck.d[i]), y = Y(ck.d[i + 1]);
    ell(c, x + 0.8 * k, y + 2 * k, 7 * k, 7 * k); fill(c, 0x5d6672, 0.45);
    ell(c, x, y, 7 * k, 7 * k); fill(c, 0xb9c3cf);
    ell(c, x + 1.5 * k, y + 1.5 * k, 5 * k, 5 * k); fill(c, 0x9aa5b2);
    ell(c, x - 2.2 * k, y - 2.4 * k, 2.6 * k, 2.2 * k); fill(c, 0xffffff, 0.95);
  }
}

/** Cookie texture (body only) for a shape and bake level: 360×360, center (180,180), R = 160 × scale. */
export function cookieKey(scene: Phaser.Scene, id: ShapeId, bake: number): string {
  const key = `pryaniki.cookie.${id}.${Math.round(bake * 100)}`;
  return paint(scene, key, 360, 360, (c) => paintCookieBody(c, id, 180, 180, 160, bakeColor(bake)), 1, false, false);
}

/** Cutter icon: a tin outline of the shape. 180×180, R = 72. */
export function cutterKey(scene: Phaser.Scene, id: ShapeId): string {
  return paint(scene, `pryaniki.cutter.${id}`, 180, 180, (c) => {
    c.lineJoin = 'round';
    shapePath(c, id, 90, 94, 72); c.lineWidth = 12; c.strokeStyle = rgba(0x6f7884); c.stroke();
    shapePath(c, id, 90, 90, 72); c.lineWidth = 10; c.strokeStyle = rgba(0xc9d1da); c.stroke();
    shapePath(c, id, 89, 88, 72); c.lineWidth = 3; c.strokeStyle = rgba(0xffffff, 0.85); c.stroke();
  });
}

export function paintPryanikiArt(scene: Phaser.Scene): void {
  paintBowl(scene, { key: 'pryaniki', body: 0xfbf3e2, rim: FOCAL.pine, inside: 0xf1f1ee, petal: 0x3f6fb0 });
  paintBoard(scene, 'pryaniki.board');
  paintPin(scene, 'pryaniki.pin');

  // paper flour bag (no text): 130×160
  paint(scene, 'pryaniki.flour', 130, 164, (c) => {
    c.beginPath(); c.moveTo(16, 40); c.lineTo(114, 40); c.lineTo(120, 156); c.lineTo(10, 156); c.closePath(); fill(c, 0xd8c9ad);
    c.beginPath(); c.moveTo(16, 40); c.lineTo(114, 40); c.lineTo(117, 150); c.lineTo(14, 150); c.closePath(); fill(c, 0xf4ecdc);
    // folded top + flour peeking
    ell(c, 65, 40, 50, 12); fill(c, 0xffffff);
    c.beginPath(); c.moveTo(16, 40); c.lineTo(30, 18); c.lineTo(100, 18); c.lineTo(114, 40); c.closePath(); fill(c, 0xe9dfca);
    // blue wheat ear
    c.strokeStyle = rgba(0x3f6fb0); c.lineWidth = 4;
    c.beginPath(); c.moveTo(65, 130); c.lineTo(65, 70); c.stroke();
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { ell(c, 65 + s * 9, 76 + i * 13, 7, 4.5); fill(c, 0x3f6fb0); }
    rr(c, 22, 52, 10, 86, 5); fill(c, 0xffffff, 0.6);
  });
  // honey jar with a checked cloth cap: 120×140
  paint(scene, 'pryaniki.honey', 120, 144, (c) => {
    rr(c, 14, 40, 92, 98, 26); fill(c, 0xb9cfd4, 0.85);
    rr(c, 19, 52, 82, 82, 22); fill(c, 0xe9a23b);
    rr(c, 19, 52, 82, 20, 10); fill(c, 0xf6c25a);
    rr(c, 26, 62, 12, 56, 6); fill(c, 0xffffff, 0.55);
    c.beginPath(); c.moveTo(4, 44); c.quadraticCurveTo(60, 4, 116, 44); c.lineTo(104, 56); c.quadraticCurveTo(60, 38, 16, 56); c.closePath(); fill(c, FOCAL.ornamentRed);
    for (let i = 0; i < 6; i++) { ell(c, 20 + i * 16, 38 - Math.sin((i / 5) * Math.PI) * 14, 3.5, 3.5); fill(c, 0xffffff); }
    rr(c, 14, 50, 92, 7, 3); fill(c, 0x8a5a3c);
  });
  // egg: 80×100
  paint(scene, 'pryaniki.egg', 80, 100, (c) => {
    ell(c, 40, 56, 32, 40); fill(c, 0xe5d3b8);
    ell(c, 40, 52, 31, 40); fill(c, 0xfaf1e2);
    ell(c, 30, 36, 8, 12); fill(c, 0xffffff, 0.8);
  });
  // saucer of spices: cinnamon sticks + star anise: 150×90
  paint(scene, 'pryaniki.spice', 150, 96, (c) => {
    ell(c, 75, 64, 70, 24); fill(c, 0x9aa7b8, 0.5);
    ell(c, 75, 60, 70, 24); fill(c, 0xfbfaf6);
    ell(c, 75, 60, 54, 17); fill(c, 0xe7e2d8);
    ell(c, 70, 58, 40, 10); fill(c, 0xa0602a);
    for (const [x, y, a] of [[60, 44, -0.25], [84, 40, 0.15]] as const) {
      c.save(); c.translate(x, y); c.rotate(a);
      rr(c, -36, -7, 72, 14, 7); fill(c, 0x8a4a22);
      rr(c, -36, -7, 72, 5, 3); fill(c, 0xb86a35);
      c.restore();
    }
    c.save(); c.translate(102, 58);
    c.beginPath();
    for (let i = 0; i < 16; i++) { const a = (i * Math.PI) / 8, r = i % 2 ? 6 : 17; c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.75); }
    c.closePath(); fill(c, 0x6e3b1d);
    ell(c, 0, 0, 4, 3); fill(c, 0xc9874a);
    c.restore();
  });
  // wooden spoon: 280×70, bowl on the left
  paint(scene, 'pryaniki.spoon', 290, 70, (c) => {
    rr(c, 80, 28, 204, 16, 8); fill(c, 0xb97a48);
    rr(c, 84, 28, 196, 6, 3); fill(c, 0xe2b07a);
    ell(c, 50, 36, 46, 26); fill(c, 0xb97a48);
    ell(c, 50, 34, 42, 22); fill(c, 0xd9a066);
    ell(c, 40, 28, 16, 6); fill(c, 0xffffff, 0.35);
  });
  // baking tray: 470×150
  paint(scene, 'pryaniki.tray', 470, 156, (c) => {
    rr(c, 4, 12, 462, 140, 22); fill(c, 0x2c3038);
    rr(c, 4, 6, 462, 136, 22); fill(c, 0x5a616d);
    rr(c, 18, 18, 434, 112, 14); fill(c, 0x3f4550);
    rr(c, 26, 10, 418, 6, 3); fill(c, 0xffffff, 0.35);
    // parchment
    const tg = c.createLinearGradient(0, 6, 470, 142);
    tg.addColorStop(0, 'rgba(255,255,255,0.5)'); tg.addColorStop(0.35, 'rgba(255,255,255,0)'); tg.addColorStop(0.6, 'rgba(255,255,255,0.22)'); tg.addColorStop(1, 'rgba(30,30,60,0.3)');
    rr(c, 4, 6, 462, 136, 22); c.fillStyle = tg; c.fill();
    rr(c, 4, 6, 462, 136, 22); c.lineWidth = 2; c.strokeStyle = rgba(0xdfe6ee, 0.7); c.stroke();
    rr(c, 30, 26, 410, 96, 8); fill(c, 0xf3e6c8);
    rr(c, 30, 26, 410, 10, 5); fill(c, 0xffffff, 0.4);
  });
  // gas stove front (no door): 500×400; oven opening (window area of the door) handled by the door texture
  paint(scene, 'pryaniki.oven', 500, 400, (c) => {
    rr(c, 10, 30, 480, 366, 30); fill(c, 0xc9bfae);
    rr(c, 10, 24, 480, 364, 30); fill(c, 0xf3ecdf);
    // cooktop with two burner grates
    rr(c, 10, 24, 480, 34, 14); fill(c, 0xe1d8c8);
    for (const x of [130, 370]) {
      ell(c, x, 26, 62, 12); fill(c, 0x3a3f48);
      ell(c, x, 24, 26, 6); fill(c, 0x6b7280);
    }
    // control strip + knobs
    rr(c, 34, 74, 432, 44, 16); fill(c, 0xe6ddcd);
    for (let i = 0; i < 4; i++) {
      const x = 96 + i * 104;
      ell(c, x, 98, 17, 17); fill(c, 0x2e3440);
      rr(c, x - 3, 84, 6, 14, 3); fill(c, 0xffffff, 0.85);
    }
    // oven cavity (seen when the door opens)
    rr(c, 50, 136, 400, 236, 20); fill(c, 0x3a2c28);
    rr(c, 70, 160, 360, 12, 6); fill(c, 0x6b5148);
    rr(c, 70, 250, 360, 8, 4); fill(c, 0x6b5148);
    // feet
    rr(c, 30, 384, 40, 14, 6); fill(c, 0x4a4f5a);
    rr(c, 430, 384, 40, 14, 6); fill(c, 0x4a4f5a);
    rr(c, 22, 40, 14, 330, 7); fill(c, 0xffffff, 0.55);
  });
  // oven door: 410×250, hinge at the bottom; window (300×120) at (55,70)
  paint(scene, 'pryaniki.ovenDoor', 410, 250, (c) => {
    rr(c, 2, 8, 406, 240, 22); fill(c, 0xd6ccbb);
    rr(c, 2, 2, 406, 238, 22); fill(c, 0xf7f1e6);
    rr(c, 50, 64, 310, 134, 22); fill(c, 0x9e9384);
    rr(c, 55, 70, 300, 122, 18); fill(c, 0x231b1f);
    // handle bar
    rr(c, 60, 18, 290, 22, 11); fill(c, 0x8f99a6);
    rr(c, 66, 20, 278, 8, 4); fill(c, 0xffffff, 0.7);
    rr(c, 70, 34, 16, 18, 4); fill(c, 0x8f99a6);
    rr(c, 324, 34, 16, 18, 4); fill(c, 0x8f99a6);
  });
  // glass glare on the oven window (drawn above the cookies inside)
  paint(scene, 'pryaniki.glare', 300, 122, (c) => {
    c.beginPath(); c.moveTo(40, 0); c.lineTo(90, 0); c.lineTo(40, 122); c.lineTo(-10, 122); c.closePath(); fill(c, 0xffffff, 0.12);
    c.beginPath(); c.moveTo(110, 0); c.lineTo(126, 0); c.lineTo(76, 122); c.lineTo(60, 122); c.closePath(); fill(c, 0xffffff, 0.1);
  });
  // piping bags, one per icing colour: 130×170, tip at (16, 160)
  ICING.forEach((col, i) => paint(scene, `pryaniki.bag.${i}`, 130, 170, (c) => {
    c.beginPath(); c.moveTo(14, 162); c.lineTo(60, 36); c.quadraticCurveTo(100, 14, 124, 62); c.closePath(); fill(c, 0xeae3d4);
    c.beginPath(); c.moveTo(18, 156); c.lineTo(58, 44); c.quadraticCurveTo(96, 26, 116, 64); c.closePath(); fill(c, 0xfaf6ee);
    // icing visible inside near the tip
    c.beginPath(); c.moveTo(18, 156); c.lineTo(40, 98); c.lineTo(66, 108); c.closePath(); fill(c, col, 0.9);
    // twist on top
    c.save(); c.translate(98, 38); c.rotate(-0.7); rr(c, -16, -12, 32, 24, 10); fill(c, 0xd8cfbd); c.restore();
    // metal tip
    c.beginPath(); c.moveTo(10, 166); c.lineTo(24, 140); c.lineTo(34, 146); c.closePath(); fill(c, 0xb9c3cf);
    rr(c, 52, 56, 10, 50, 5); fill(c, 0xffffff, 0.8);
  }));
  // tool icons: sprinkles jar, dragée dish
  paint(scene, 'pryaniki.sprJar', 90, 100, (c) => {
    rr(c, 12, 18, 66, 78, 18); fill(c, 0xbcd3d8, 0.85);
    const r = rng(11);
    for (let i = 0; i < 30; i++) {
      c.save(); c.translate(20 + r() * 50, 36 + r() * 52); c.rotate(r() * 3);
      rr(c, -5, -2, 10, 4, 2); fill(c, SPRINKLE[i % SPRINKLE.length]); c.restore();
    }
    rr(c, 8, 8, 74, 16, 7); fill(c, FOCAL.ornamentRed);
    rr(c, 18, 30, 8, 50, 4); fill(c, 0xffffff, 0.6);
  });
  paint(scene, 'pryaniki.drgDish', 100, 80, (c) => {
    ell(c, 50, 52, 46, 20); fill(c, 0x9aa7b8, 0.5);
    ell(c, 50, 48, 46, 20); fill(c, 0xfbfaf6);
    ell(c, 50, 48, 34, 13); fill(c, 0x3f6fb0, 0.25);
    for (const [x, y] of [[36, 44], [50, 40], [64, 44], [43, 52], [57, 52], [50, 30], [40, 34], [60, 34]]) {
      ell(c, x, y + 1.5, 7, 7); fill(c, 0x5d6672, 0.5);
      ell(c, x, y, 7, 7); fill(c, 0xc4cdd8);
      ell(c, x - 2, y - 2.5, 2.6, 2.2); fill(c, 0xffffff);
    }
  });
  // serving plate (white, red rim, gold line): 520×230
  paint(scene, 'pryaniki.plate', 520, 236, (c) => {
    ell(c, 260, 126, 250, 104); fill(c, 0x9aa7b8, 0.5);
    ell(c, 260, 116, 250, 104); fill(c, 0xfbfaf6);
    ell(c, 260, 116, 238, 96); fill(c, FOCAL.ornamentRed);
    ell(c, 260, 116, 228, 90); fill(c, 0xfbfaf6);
    c.beginPath(); c.ellipse(260, 116, 216, 84, 0, 0, Math.PI * 2); c.lineWidth = 2.5; c.strokeStyle = rgba(FOCAL.gold); c.stroke();
    ell(c, 260, 120, 160, 60); fill(c, 0xeceae4);
    ell(c, 260, 116, 158, 58); fill(c, 0xfbfaf6);
  });
}

/** A finished cookie (body + icing) into its own texture: 360×360, R = 160. */
export function paintFinished(scene: Phaser.Scene, key: string, ck: Cookie, res = 1, R = 160, repaint = true): string {
  const size = Math.ceil(R * 2.25);
  return paint(scene, key, size, size, (c) => {
    paintCookieBody(c, ck.s, size / 2, size / 2, R, bakeColor(ck.b / 100));
    paintDeco(c, ck, size / 2, size / 2, R);
  }, res, repaint, false);
}
