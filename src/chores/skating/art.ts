/**
 * Skating art — baked ONCE at 1× (keys prefixed 'skating.' are freed on exit by main.ts hygiene).
 *   scene: far snowy bank (firs, an izba, fence, poles), the cleared pond ice, the near bank (bench, lantern)
 *   sprites: hoop, lantern post, puck, goal net
 * Anchors (window panes, bulbs, lamp glass) come from running the same draw code on a no-op context.
 */
import { PROP_FINISH, PAL, TAU, birch, canvasTex, circ, css, drift, ell, fir, line, poly, rr, type Ctx } from '../../scenes/map/canvas';
import { snowman } from '../../scenes/map/art';

export interface Geo {
  bankTop: number;
  ice: { cx: number; cy: number; rx: number; ry: number };
  /** where the skater's feet may go */
  bounds: { cx: number; cy: number; rx: number; ry: number };
  /** perspective scale at y (far = smaller) */
  s(y: number): number;
}

export function geoFor(H: number): Geo {
  const ice = { cx: 360, cy: Math.round(H * 0.6), rx: 346, ry: Math.round(H * 0.27) };
  const top = ice.cy - ice.ry;
  return {
    bankTop: Math.round(H * 0.2),
    ice,
    bounds: { cx: 360, cy: ice.cy + 6, rx: 312, ry: ice.ry - 26 },
    s: (y: number) => 0.78 + 0.42 * Math.max(0, Math.min(1, (y - top) / (ice.ry * 2))),
  };
}

export interface SceneAnchors {
  windows: number[][];
  bulbs: { x: number; y: number; c: number }[];
  lamp: { x: number; y: number };
  chimney: { x: number; y: number };
}

const NULL_CTX = new Proxy({}, { get: () => () => undefined, set: () => true }) as unknown as Ctx;
const BULBS = [0xf2c14e, 0xe8505b, 0x56b6e0, 0x79c56d];
const ICE_T = 0xbfe3f2, ICE_B = 0x8fc4de;

export const sceneKey = (H: number) => `skating.scene.${H}`;

export function bakeScene(scene: Phaser.Scene, H: number, g: Geo): SceneAnchors {
  const run = (c: Ctx): SceneAnchors => {
    const a: SceneAnchors = { windows: [], bulbs: [], lamp: { x: 0, y: 0 }, chimney: { x: 0, y: 0 } };
    drawScene(c, H, g, a);
    return a;
  };
  let a: SceneAnchors | null = null;
  canvasTex(scene, sceneKey(H), 720, H - g.bankTop, (c) => { a = run(c); }, 0, g.bankTop, PROP_FINISH);
  return a ?? run(NULL_CTX);
}

function drawScene(c: Ctx, H: number, g: Geo, a: SceneAnchors): void {
  const { cx, cy, rx, ry } = g.ice;
  const iceTop = cy - ry;
  // ── far bank: snow strip with a soft wavy top
  c.fillStyle = css(PAL.snow);
  c.beginPath();
  c.moveTo(0, g.bankTop + 40);
  for (let x = 0; x <= 720; x += 30) c.lineTo(x, g.bankTop + 34 - 10 * Math.sin(x * 0.012 + 1));
  c.lineTo(720, H); c.lineTo(0, H); c.closePath(); c.fill();
  ell(c, 360, iceTop - 18, 420, 26, PAL.snowSh, 0.5);
  // far bank life (back to front): firs, an izba with smoke, a fence, birches, a snowman
  const fy = iceTop - 24;
  for (let i = 0; i < 16; i++) {
    const x = -10 + i * 48 + ((i * 37) % 19);
    const behind = x > 250 && x < 470; // smaller firs further back behind the house
    const y = fy - 18 - ((i * 13) % 14) - (behind ? 30 : 0);
    fir(c, x, y, (0.62 + ((i * 7) % 5) * 0.05) * (behind ? 0.85 : 1), i % 3 === 0 || behind);
  }
  izba(c, 360, fy - 6, 0.95, a);
  for (const [x, k] of [[236, 0.8], [500, 0.72]] as const) birch(c, x, fy + 2, k);
  fence(c, 120, 260, fy + 8);
  fence(c, 460, 640, fy + 8);
  snowman(c, 600, fy + 14, 0.75);
  // string-light poles at both ends of the far bank, wire sagging over the ice
  const p1 = { x: 64, y: iceTop + 18 }, p2 = { x: 656, y: iceTop + 18 };
  for (const p of [p1, p2]) {
    line(c, [p.x, p.y, p.x, p.y - 118], 0x5e4a3c, 5);
    circ(c, p.x, p.y - 120, 5, PAL.snow);
    drift(c, p.x, p.y + 2, 46, 14);
  }
  c.strokeStyle = css(0x3c4458, 0.85); c.lineWidth = 1.6;
  const n = 26;
  for (const [sag, off] of [[52, 0], [30, 22]] as const) {
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const x = p1.x + (p2.x - p1.x) * t, y = p1.y - 116 + off + Math.sin(t * Math.PI) * sag;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      if (i > 0 && i < n && (off === 0 || i % 2 === 0)) a.bulbs.push({ x, y: y + 3, c: BULBS[(i + off) % 4] });
    }
    c.stroke();
  }

  // ── the ice: bank rim, cleared ice with a soft vertical gradient, reflections, scratches of the day
  ell(c, cx + 4, cy + 10, rx + 26, ry + 20, PAL.snowSh2, 0.7);
  ell(c, cx, cy + 4, rx + 20, ry + 14, PAL.snowSh);
  const grad = c.createLinearGradient(0, cy - ry, 0, cy + ry);
  grad.addColorStop(0, css(ICE_T)); grad.addColorStop(1, css(ICE_B));
  c.fillStyle = grad;
  c.beginPath(); c.ellipse(cx, cy, rx, ry, 0, 0, TAU); c.fill();
  // darker clear-ice patches
  ell(c, cx + 90, cy + ry * 0.35, 150, ry * 0.22, 0x7fb6d2, 0.35, -0.1);
  ell(c, cx - 140, cy - ry * 0.1, 90, ry * 0.14, 0x86bcd7, 0.3, 0.2);
  // sky reflection + glints
  ell(c, cx - 40, cy - ry * 0.55, rx * 0.72, ry * 0.2, 0xffffff, 0.22);
  for (const [x, y, w] of [[-190, -0.25, 70], [120, -0.42, 54], [-60, 0.15, 90], [200, 0.1, 40]]) {
    poly(c, [cx + x, cy + y * ry, cx + x + w, cy + y * ry - 12, cx + x + w + 8, cy + y * ry - 8, cx + x + 8, cy + y * ry + 4], 0xffffff, 0.35);
  }
  // faint old skate scribbles
  c.strokeStyle = css(0xffffff, 0.28); c.lineWidth = 1.4;
  for (const [k, a0, a1] of [[0.8, 0.3, 2.2], [0.55, 3.6, 5.4], [0.35, 1.2, 3.4], [0.68, 4.4, 6.1]]) {
    c.beginPath(); c.ellipse(cx + 10, cy, rx * k, ry * k, 0.05, a0, a1); c.stroke();
  }
  // hairline cracks
  line(c, [cx + 150, cy - 30, cx + 190, cy - 10, cx + 230, cy - 18, cx + 250, cy + 6], 0xffffff, 1, 0.4);
  line(c, [cx - 220, cy + 60, cx - 180, cy + 76, cx - 150, cy + 70], 0xffffff, 1, 0.35);
  // snow shovelled to the rim (a cleared rink)
  for (let i = 0; i < 44; i++) {
    const t = (i / 44) * TAU;
    const x = cx + Math.cos(t) * (rx + 4), y = cy + Math.sin(t) * (ry + 3);
    const s = g.s(y);
    circ(c, x + 2, y + 3, (10 + (i % 3) * 3) * s, PAL.snowSh);
    circ(c, x, y, (9 + (i % 3) * 3) * s, PAL.snow);
  }

  // ── near bank: drifts, a bench with a thermos and mittens, a lantern
  const nb = cy + ry;
  drift(c, 120, nb + 46, 240, 40);
  drift(c, 610, nb + 54, 260, 44);
  drift(c, 360, H - 10, 500, 46);
  bench(c, 128, nb + 40);
  lamp(c, 640, nb + 30, a);
  // a little skate-rack sign post (no text)
  line(c, [520, nb + 52, 520, nb - 4], PAL.woodD, 5);
  rr(c, 488, nb - 30, 64, 32, 8, PAL.wood);
  rr(c, 492, nb - 26, 56, 24, 6, 0xb77d52);
  // a pair of skates on the sign
  for (const dx of [-12, 12]) {
    rr(c, 520 + dx - 7, nb - 22, 14, 12, 4, 0xf4f0e8);
    line(c, [520 + dx - 9, nb - 8, 520 + dx + 9, nb - 8], 0x9aa6b8, 2);
  }
  line(c, [490, nb - 32, 550, nb - 32], PAL.snow, 4);
}

function izba(c: Ctx, x: number, y: number, s: number, a: SceneAnchors): void {
  ell(c, x + 10 * s, y + 3, 110 * s, 12 * s, PAL.snowSh, 0.9);
  rr(c, x - 90 * s, y - 58 * s, 180 * s, 58 * s, 3 * s, 0x8a5a3c);
  for (let i = 1; i < 7; i++) line(c, [x - 90 * s, y - i * 8.5 * s, x + 90 * s, y - i * 8.5 * s], 0x6f4329, 1.4 * s);
  for (let i = 0; i < 7; i++) { circ(c, x - 90 * s, y - 4 * s - i * 8.5 * s, 4 * s, 0xd9a36c); circ(c, x + 90 * s, y - 4 * s - i * 8.5 * s, 4 * s, 0xd9a36c); }
  // roof: blue-shadowed outline, wooden eave board, snow
  poly(c, [x - 112 * s, y - 52 * s, x - 72 * s, y - 108 * s, x + 72 * s, y - 108 * s, x + 112 * s, y - 52 * s], PAL.snowSh2);
  rr(c, x - 104 * s, y - 62 * s, 208 * s, 10 * s, 3 * s, 0x6f4329);
  poly(c, [x - 108 * s, y - 56 * s, x - 70 * s, y - 104 * s, x + 70 * s, y - 104 * s, x + 108 * s, y - 56 * s], PAL.snow);
  poly(c, [x + 30 * s, y - 104 * s, x + 70 * s, y - 104 * s, x + 108 * s, y - 56 * s, x + 60 * s, y - 56 * s], PAL.snowSh, 0.55);
  line(c, [x - 70 * s, y - 104 * s, x + 70 * s, y - 104 * s], 0xffffff, 3 * s);
  poly(c, [x - 108 * s, y - 56 * s, x + 108 * s, y - 56 * s, x + 104 * s, y - 50 * s, x - 104 * s, y - 50 * s], PAL.snowSh);
  for (let i = 0; i <= 12; i++) circ(c, x - 104 * s + i * 17.3 * s, y - 52 * s, 5 * s, PAL.snow);
  rr(c, x + 40 * s, y - 126 * s, 14 * s, 26 * s, 2 * s, 0xb4553f);
  rr(c, x + 37 * s, y - 130 * s, 20 * s, 7 * s, 3 * s, PAL.snow);
  a.chimney = { x: x + 47 * s, y: y - 132 * s };
  // three windows with carved frames
  for (const wx of [-56, 0, 56]) {
    const x0 = x + (wx - 13) * s, y0 = y - 44 * s, w = 26 * s, h = 26 * s;
    rr(c, x0 - 4 * s, y0 - 4 * s, w + 8 * s, h + 8 * s, 3 * s, PAL.cream);
    rr(c, x0, y0, w, h, 2 * s, PAL.glass);
    a.windows.push([x0, y0, x0 + w, y0, x0 + w, y0 + h, x0, y0 + h]);
    line(c, [x0 + w / 2, y0, x0 + w / 2, y0 + h], PAL.cream, 2 * s);
    line(c, [x0, y0 + h / 2, x0 + w, y0 + h / 2], PAL.cream, 2 * s);
    poly(c, [x0 - 6 * s, y0 - 4 * s, x0 + w / 2, y0 - 14 * s, x0 + w + 6 * s, y0 - 4 * s], 0x3f6fb0);
    line(c, [x0 - 4 * s, y0 + h + 4 * s, x0 + w + 4 * s, y0 + h + 4 * s], PAL.snow, 4 * s);
  }
  for (let i = 0; i < 10; i++) circ(c, x - 90 * s + i * 20 * s, y + 1, 6 * s, PAL.snow);
}

function fence(c: Ctx, x0: number, x1: number, y: number): void {
  line(c, [x0, y - 14, x1, y - 14], PAL.woodD, 3);
  for (let x = x0; x <= x1; x += 12) {
    poly(c, [x, y, x, y - 22, x + 4, y - 26, x + 8, y - 22, x + 8, y], 0xa8744e);
    circ(c, x + 4, y - 26, 4, PAL.snow);
  }
}

function bench(c: Ctx, x: number, y: number): void {
  ell(c, x, y + 4, 90, 12, PAL.snowSh);
  for (const dx of [-62, 62]) line(c, [x + dx, y, x + dx, y - 30], PAL.woodD, 6);
  for (const dx of [-62, 62]) line(c, [x + dx, y - 34, x + dx + 4, y - 70], PAL.woodD, 5);
  rr(c, x - 80, y - 40, 160, 12, 5, PAL.wood);
  rr(c, x - 80, y - 64, 160, 10, 5, PAL.wood);
  rr(c, x - 80, y - 80, 160, 10, 5, PAL.wood);
  line(c, [x - 80, y - 41, x + 80, y - 41], PAL.snow, 5);
  line(c, [x - 80, y - 81, x + 80, y - 81], PAL.snow, 5);
  // thermos + a pair of mittens
  rr(c, x + 30, y - 76, 18, 36, 6, PAL.red);
  rr(c, x + 30, y - 82, 18, 8, 3, 0x9aa6b8);
  rr(c, x - 40, y - 52, 24, 14, 6, 0x3f6fb0);
  rr(c, x - 22, y - 50, 22, 12, 6, 0x3f6fb0);
  circ(c, x - 30, y - 46, 2.5, PAL.snow);
}

function lamp(c: Ctx, x: number, y: number, a: SceneAnchors): void {
  ell(c, x, y + 2, 20, 6, PAL.snowSh);
  line(c, [x, y, x, y - 130], 0x3c4458, 6);
  rr(c, x - 14, y - 160, 28, 30, 6, 0x3c4458);
  rr(c, x - 10, y - 156, 20, 22, 4, 0xf6e2b4);
  poly(c, [x - 18, y - 160, x, y - 176, x + 18, y - 160], 0x3c4458);
  ell(c, x, y - 174, 14, 5, PAL.snow);
  a.lamp = { x, y: y - 145 };
}

// ───────────────────────────── sprites ─────────────────────────────

/** Gold hoop standing on the ice. 80×92, origin bottom-centre (40, 88). */
export function bakeHoop(scene: Phaser.Scene): string {
  const key = 'skating.hoop';
  canvasTex(scene, key, 80, 92, (c) => {
    c.lineWidth = 7; c.strokeStyle = css(0xc99a2e);
    c.beginPath(); c.ellipse(40, 46, 30, 40, 0, 0, TAU); c.stroke();
    c.lineWidth = 4.5; c.strokeStyle = css(PAL.gold);
    c.beginPath(); c.ellipse(39, 45, 30, 40, 0, 0, TAU); c.stroke();
    c.lineWidth = 2; c.strokeStyle = css(0xffffff, 0.7);
    c.beginPath(); c.ellipse(39, 45, 30, 40, 0, Math.PI * 1.1, Math.PI * 1.45); c.stroke();
    // little stand feet + red bow on top
    line(c, [30, 86, 50, 86], 0x9aa6b8, 3);
    poly(c, [40, 6, 28, 0, 28, 12], PAL.red);
    poly(c, [40, 6, 52, 0, 52, 12], PAL.red);
    circ(c, 40, 6, 3.5, 0xb83a44);
  });
  return key;
}

/** Lantern on a post (for the night variant). 40×120, origin bottom-centre (20, 118). Glass at (20, 22). */
export function bakeLantern(scene: Phaser.Scene): string {
  const key = 'skating.lantern';
  canvasTex(scene, key, 40, 120, (c) => {
    ell(c, 20, 116, 16, 4, PAL.snowSh);
    line(c, [20, 116, 20, 40], PAL.woodD, 5);
    rr(c, 8, 10, 24, 30, 6, 0x3c4458);
    rr(c, 11, 13, 18, 22, 4, 0xe9e2cf);
    line(c, [20, 13, 20, 35], 0x3c4458, 1.5);
    poly(c, [5, 10, 20, 0, 35, 10], 0x3c4458);
    ell(c, 20, 3, 10, 3.5, PAL.snow);
    drift(c, 20, 114, 30, 9);
  });
  return key;
}

export function bakePuck(scene: Phaser.Scene): string {
  const key = 'skating.puck';
  canvasTex(scene, key, 34, 20, (c) => {
    ell(c, 17, 13, 15, 6, 0x1d2333, 0.25);
    ell(c, 17, 11, 14, 6, 0x2a2f3c);
    ell(c, 17, 8, 14, 6, 0x3c4458);
    ell(c, 13, 7, 5, 1.6, 0xffffff, 0.35);
  });
  return key;
}

/** Small hockey goal, mouth facing LEFT. 110×96, origin bottom-left (0, 92). */
export function bakeNet(scene: Phaser.Scene): string {
  const key = 'skating.net';
  canvasTex(scene, key, 110, 96, (c) => {
    // back frame (perspective) + mesh
    poly(c, [8, 90, 60, 70, 60, 26, 8, 44], 0xffffff, 0.35);
    c.strokeStyle = css(0xe8eef6, 0.9); c.lineWidth = 1.2;
    for (let i = 0; i <= 6; i++) { const t = i / 6; c.beginPath(); c.moveTo(8 + 52 * t, 90 - 20 * t); c.lineTo(8 + 52 * t, 44 - 18 * t); c.stroke(); }
    for (let i = 0; i <= 5; i++) { const t = i / 5; c.beginPath(); c.moveTo(8, 44 + 46 * t); c.lineTo(60, 26 + 44 * t); c.stroke(); }
    // red posts + crossbar (front)
    line(c, [8, 92, 8, 40], PAL.red, 6);
    line(c, [8, 40, 60, 22], PAL.red, 6);
    line(c, [60, 22, 60, 72], PAL.red, 5);
    line(c, [60, 72, 100, 84], 0xb83a44, 4);
    line(c, [8, 92, 52, 92], 0xb83a44, 4);
    ell(c, 30, 94, 34, 4, PAL.snowSh, 0.6);
    line(c, [6, 38, 62, 20], PAL.snow, 3);
  });
  return key;
}
