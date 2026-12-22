/**
 * Ice-fishing art — baked ONCE at 1× (keys prefixed 'fishing.' are freed on exit by main.ts hygiene).
 *   scene: dusk sky, far firs, snowy bank, ice surface (top) + dark water cross-section (bottom)
 *   slab:  the side-view ice slab (the scene cuts a gap into it as the hole grows)
 *   fish:  glossy painted species textures facing right, float, lantern
 */
import { PAL, PROP_FINISH, canvasTex, circ, css, ell, fir, line, poly, rngFrom, rr, type Ctx } from '../../scenes/map/canvas';

export interface Geo { S: number; slabH: number; waterTop: number; floor: number; holeX: number; holeY: number }

export function geoFor(H: number): Geo {
  const S = Math.round(H * 0.36), slabH = 54;
  return { S, slabH, waterTop: S + slabH, floor: H - 40, holeX: 360, holeY: S - 40 };
}
/** Hole spots on the ice, shallow reeds (left) → deep pit (right). */
export const HOLE_X = [200, 360, 520] as const;
/** The lake bed slopes from shallow (left) to deep (right). */
export function floorAt(g: Geo, x: number): number {
  const u = Math.min(1, Math.max(0, x / 720)), s = u * u * (3 - 2 * u);
  return g.waterTop + (g.floor - g.waterTop) * (0.4 + 0.6 * s) + Math.sin(x * 0.02) * 8;
}

/** Fish book species (the hub badge counts them). Order = book order. */
export type Species = 'perch' | 'ruffe' | 'roach' | 'pike' | 'gold' | 'bream' | 'catfish';
export const SPECIES: Species[] = ['perch', 'ruffe', 'roach', 'bream', 'pike', 'catfish', 'gold'];
/** Funny / lovely things that come up on the hook instead of a fish. */
export type Find = 'boot' | 'mitten' | 'bottle';
export const FINDS: Find[] = ['boot', 'mitten', 'bottle'];
export type Bait = 'worm' | 'bread' | 'lure';
export const BAITS: Bait[] = ['worm', 'bread', 'lure'];

interface FishSpec {
  w: number; h: number; th: number;
  back: number; mid: number; belly: number; fin: number;
  bars?: number; spots?: number; spotC?: number; spiky?: boolean; pike?: boolean; cat?: boolean;
}
const SPEC: Record<Species, FishSpec> = {
  perch: { w: 200, h: 110, th: 0.4, back: 0x3c6b3a, mid: 0x9bb04a, belly: 0xf1e6a6, fin: 0xe2512f, bars: 6, spiky: true },
  ruffe: { w: 170, h: 96, th: 0.38, back: 0x6a5a34, mid: 0xa88f4c, belly: 0xe6d8a0, fin: 0x9c7a3a, spots: 16, spotC: 0x3d3220, spiky: true },
  roach: { w: 200, h: 104, th: 0.37, back: 0x5d7f9e, mid: 0xc4d3de, belly: 0xf4f7fb, fin: 0xe8504a },
  pike: { w: 300, h: 100, th: 0.27, back: 0x3d6b3a, mid: 0x7f9d4a, belly: 0xe9e3b0, fin: 0xb86a30, spots: 14, spotC: 0xe6d78a, pike: true },
  gold: { w: 190, h: 110, th: 0.4, back: 0xe59a1c, mid: 0xffcf43, belly: 0xfff0a8, fin: 0xff8a2a },
  bream: { w: 220, h: 150, th: 0.5, back: 0x4d4128, mid: 0xb08a4a, belly: 0xeedcaa, fin: 0x6a5040 },
  catfish: { w: 340, h: 112, th: 0.3, back: 0x2c3838, mid: 0x5a665c, belly: 0xd6cfb6, fin: 0x34403e, spots: 22, spotC: 0x1c2424, cat: true },
};
export const fishKey = (s: Species) => `fishing.fish.${s}`;
export const fishSize = (s: Species) => ({ w: SPEC[s].w, h: SPEC[s].h });

function body(c: Ctx, w: number, h: number, th: number): void {
  const x0 = w * 0.2, x1 = w - 8, cy = h / 2, t = h * th;
  c.beginPath();
  c.moveTo(x1, cy + 3);
  c.bezierCurveTo(x1 - 14, cy - t * 0.95, w * 0.62, cy - t * 1.2, x0 + 10, cy - t * 0.38);
  c.lineTo(x0, cy - t * 0.2); c.lineTo(x0, cy + t * 0.2);
  c.bezierCurveTo(w * 0.55, cy + t * 1.15, x1 - 16, cy + t * 0.95, x1, cy + 3);
  c.closePath();
}

function drawFish(c: Ctx, sp: FishSpec, name: Species): void {
  const { w, h } = sp, cy = h / 2, rnd = rngFrom('fish' + name);
  const fin = (pts: number[], a = 0.95) => {
    c.fillStyle = css(sp.fin, a); c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.closePath(); c.fill();
  };
  // tail + fins behind the body
  const x0 = w * 0.2;
  fin([x0 + 6, cy, 3, cy - h * 0.34, w * 0.1, cy, 3, cy + h * 0.34]);
  if (sp.pike) fin([w * 0.26, cy - h * 0.2, w * 0.22, cy - h * 0.42, w * 0.4, cy - h * 0.2]);
  else if (sp.cat) { fin([w * 0.6, cy - h * 0.26, w * 0.64, cy - h * 0.42, w * 0.7, cy - h * 0.26]); fin([w * 0.22, cy + h * 0.08, w * 0.3, cy + h * 0.36, w * 0.62, cy + h * 0.3, w * 0.66, cy + h * 0.12], 0.9); }
  else {
    const top = cy - h * sp.th * 1.1;
    fin([w * 0.4, top + 4, w * 0.5, top - h * 0.2, w * 0.58, top - h * (sp.spiky ? 0.26 : 0.16), w * 0.72, top + 4], 0.95);
  }
  fin([w * 0.5, cy + h * sp.th * 0.9, w * 0.44, cy + h * 0.46, w * 0.6, cy + h * sp.th * 0.9], 0.9);
  // body gradient
  const g = c.createLinearGradient(0, cy - h * sp.th * 1.2, 0, cy + h * sp.th * 1.1);
  g.addColorStop(0, css(sp.back)); g.addColorStop(0.45, css(sp.mid)); g.addColorStop(0.78, css(sp.belly)); g.addColorStop(1, css(sp.belly));
  body(c, w, h, sp.th); c.fillStyle = g; c.fill();
  c.save(); body(c, w, h, sp.th); c.clip();
  if (sp.bars) {
    c.fillStyle = css(0x24391f, 0.55);
    for (let i = 0; i < sp.bars; i++) { const x = w * (0.32 + i * 0.075); c.beginPath(); c.moveTo(x, cy - h * 0.5); c.lineTo(x + 9, cy - h * 0.5); c.lineTo(x + 3, cy + h * 0.14); c.lineTo(x - 5, cy + h * 0.14); c.fill(); }
  }
  if (sp.spots) for (let i = 0; i < sp.spots; i++) { c.fillStyle = css(sp.spotC!, 0.7); c.beginPath(); c.ellipse(w * (0.28 + rnd() * 0.58), cy - h * sp.th * 0.5 + rnd() * h * sp.th * 0.8, 3 + rnd() * 4, 2.5 + rnd() * 3, 0, 0, 7); c.fill(); }
  if (name === 'roach' || name === 'gold') { // scales
    c.strokeStyle = css(0xffffff, 0.2); c.lineWidth = 1.5;
    for (let r = 0; r < 4; r++) for (let i = 0; i < 9; i++) { c.beginPath(); c.arc(w * 0.3 + i * 15 + (r % 2) * 7, cy - h * 0.12 + r * 11, 8, 0.4, 2.7); c.stroke(); }
  }
  // glossy streak on the back + lateral line
  const hg = c.createLinearGradient(0, cy - h * sp.th, 0, cy - h * 0.02);
  hg.addColorStop(0, 'rgba(255,255,255,0.55)'); hg.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = hg; c.beginPath(); c.ellipse(w * 0.55, cy - h * sp.th * 0.62, w * 0.3, h * sp.th * 0.26, -0.04, 0, 7); c.fill();
  c.restore();
  // gill + eye + mouth
  c.strokeStyle = css(0x2a2a3a, 0.45); c.lineWidth = 3; c.beginPath(); c.arc(w * 0.72, cy + 3, h * 0.28, 2.4, 3.9); c.stroke();
  circ(c, w - 36, cy - h * 0.05, 9, 0xfff6e0); circ(c, w - 34, cy - h * 0.05, 5.5, name === 'roach' ? 0xc22b2b : 0x1d2333); circ(c, w - 32, cy - h * 0.05 - 2, 1.8, 0xffffff);
  c.strokeStyle = css(0x2a2a3a, 0.5); c.lineWidth = 2.5; c.beginPath(); c.moveTo(w - 8, cy + 3); c.lineTo(w - 22, cy + 6); c.stroke();
  if (sp.cat) { // whiskers
    c.strokeStyle = css(0x1c2424, 0.9); c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath(); c.moveTo(w - 14, cy + 2); c.quadraticCurveTo(w - 30, cy + 30, w - 64, cy + 40); c.stroke();
    c.beginPath(); c.moveTo(w - 12, cy - 2); c.quadraticCurveTo(w - 20, cy - 26, w - 52, cy - 34); c.stroke();
  }
}

export function bakeFish(scene: Phaser.Scene): void {
  for (const s of SPECIES) {
    const sp = SPEC[s];
    canvasTex(scene, fishKey(s), sp.w, sp.h, (c) => drawFish(c, sp, s), 0, 0, PROP_FINISH);
  }
  canvasTex(scene, 'fishing.float', 44, 76, (c) => {
    c.strokeStyle = css(0xe8e0d0); c.lineWidth = 4; c.beginPath(); c.moveTo(22, 2); c.lineTo(22, 26); c.stroke();
    ell(c, 22, 52, 15, 22, 0xf4f7fb); c.save(); c.beginPath(); c.ellipse(22, 52, 15, 22, 0, 0, 7); c.clip();
    c.fillStyle = css(0xd8434e); c.fillRect(0, 22, 44, 24); c.restore();
    ell(c, 16, 46, 4, 9, 0xffffff, 0.5);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, 'fishing.lantern', 56, 150, (c) => {
    c.strokeStyle = css(PAL.woodD); c.lineWidth = 8; c.beginPath(); c.moveTo(28, 40); c.lineTo(28, 148); c.stroke();
    c.fillStyle = css(PAL.woodD); c.fillRect(8, 22, 40, 8);
    c.fillStyle = css(0xffc76b); c.beginPath(); c.roundRect(12, 30, 32, 40, 8); c.fill();
    c.fillStyle = css(0x3a2a24); c.fillRect(10, 26, 36, 6); c.fillRect(10, 68, 36, 6);
    ell(c, 28, 50, 6, 13, 0xfff4cc);
  }, 0, 0, PROP_FINISH);
}

export const findKey = (f: Find) => `fishing.find.${f}`;
export const baitKey = (b: Bait) => `fishing.bait.${b}`;

/** Props: finds, bait icons, bucket, crate, cat, thermos. */
export function bakeProps(scene: Phaser.Scene): void {
  canvasTex(scene, findKey('boot'), 150, 130, (c) => {
    poly(c, [30, 10, 82, 10, 86, 74, 136, 92, 140, 120, 26, 120], 0x5a4636);
    poly(c, [26, 112, 140, 112, 142, 124, 22, 124], 0x2a211c);
    rr(c, 26, 6, 62, 16, 6, 0x6e5644);
    line(c, [40, 40, 74, 44], 0x3e3026, 4, 0.6); line(c, [96, 88, 108, 96], 0x3e3026, 4, 0.6);
    ell(c, 120, 60, 14, 6, 0x6fae6a, 0.9, -0.4); // a bit of weed
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, findKey('mitten'), 120, 140, (c) => {
    c.fillStyle = css(0xd8434e); c.beginPath(); c.moveTo(24, 110); c.lineTo(20, 52); c.bezierCurveTo(20, 6, 92, 0, 96, 50); c.lineTo(98, 110); c.closePath(); c.fill();
    ell(c, 18, 66, 14, 24, 0xd8434e, 1, -0.5);
    rr(c, 18, 104, 86, 30, 10, 0xf4f7fb);
    for (let i = 0; i < 6; i++) circ(c, 28 + i * 14, 119, 4, 0xcfdced);
    const sf = (x: number, y: number) => { for (let k = 0; k < 3; k++) { const a = (k * Math.PI) / 3; line(c, [x - Math.cos(a) * 12, y - Math.sin(a) * 12, x + Math.cos(a) * 12, y + Math.sin(a) * 12], 0xf4f7fb, 3.5); } };
    sf(60, 60);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, findKey('bottle'), 90, 160, (c) => {
    rr(c, 34, 4, 22, 14, 4, 0x9b6442);
    c.fillStyle = css(0x3f8f6a, 0.85); c.beginPath(); c.moveTo(36, 18); c.lineTo(54, 18); c.lineTo(56, 48); c.bezierCurveTo(80, 60, 80, 70, 80, 90); c.lineTo(80, 146); c.quadraticCurveTo(80, 156, 70, 156); c.lineTo(20, 156); c.quadraticCurveTo(10, 156, 10, 146); c.lineTo(10, 90); c.bezierCurveTo(10, 70, 10, 60, 34, 48); c.closePath(); c.fill();
    rr(c, 26, 74, 38, 70, 6, 0xfff3d6); line(c, [32, 86, 58, 86], 0xd8434e, 3); line(c, [32, 98, 52, 98], 0x3f6fb0, 3);
    ell(c, 24, 100, 5, 36, 0xffffff, 0.35);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, baitKey('worm'), 72, 72, (c) => {
    c.strokeStyle = css(0xd86a7a); c.lineWidth = 11; c.lineCap = 'round';
    c.beginPath(); c.moveTo(12, 52); c.bezierCurveTo(20, 20, 40, 66, 48, 34); c.quadraticCurveTo(54, 14, 62, 24); c.stroke();
    c.strokeStyle = css(0xffffff, 0.35); c.lineWidth = 3; c.beginPath(); c.moveTo(16, 44); c.bezierCurveTo(22, 24, 38, 56, 46, 30); c.stroke();
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, baitKey('bread'), 72, 72, (c) => {
    ell(c, 36, 38, 28, 22, 0xc98a4a); ell(c, 36, 40, 22, 16, 0xf6e6c0);
    for (let i = 0; i < 7; i++) circ(c, 24 + (i * 7) % 26, 34 + (i * 5) % 12, 2, 0xe0c690);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, baitKey('lure'), 72, 72, (c) => {
    line(c, [36, 4, 36, 22], 0xe8e0d0, 3);
    c.fillStyle = css(0xd9a23a); c.beginPath(); c.moveTo(36, 20); c.bezierCurveTo(58, 26, 52, 56, 36, 60); c.bezierCurveTo(20, 56, 14, 26, 36, 20); c.fill();
    circ(c, 36, 34, 5, 0xd8434e); ell(c, 30, 40, 4, 10, 0xffffff, 0.5);
    c.strokeStyle = css(0xc9d3e6); c.lineWidth = 3; c.beginPath(); c.arc(42, 62, 6, -0.4, 3.4); c.stroke();
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, 'fishing.bucket', 132, 120, (c) => {
    ell(c, 66, 112, 58, 8, 0x2b2d70, 0.25);
    c.strokeStyle = css(0x6a7a96); c.lineWidth = 5; c.beginPath(); c.arc(66, 34, 52, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    c.fillStyle = css(0x7f93b4); c.beginPath(); c.moveTo(10, 30); c.lineTo(122, 30); c.lineTo(108, 110); c.lineTo(24, 110); c.closePath(); c.fill();
    c.fillStyle = css(0xa9bbd8); c.fillRect(18, 52, 98, 8); c.fillRect(22, 84, 90, 8);
    ell(c, 66, 30, 56, 12, 0x5c6c8c); ell(c, 66, 32, 50, 9, 0x2a4a6a);
    ell(c, 30, 70, 6, 30, 0xffffff, 0.3);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, 'fishing.crate', 170, 120, (c) => {
    ell(c, 85, 112, 80, 8, 0x2b2d70, 0.25);
    poly(c, [8, 26, 162, 26, 154, 110, 16, 110], PAL.wood);
    for (let i = 0; i < 3; i++) rr(c, 12, 32 + i * 26, 146, 20, 3, i % 2 ? PAL.woodL : 0xa86e48);
    poly(c, [4, 18, 166, 18, 162, 30, 8, 30], PAL.woodD);
    rr(c, 70, 44, 30, 10, 5, PAL.woodD);
    for (const [x, y] of [[20, 38], [150, 38], [22, 98], [148, 98]]) circ(c, x, y, 3, 0x3a2a24);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, 'fishing.cat', 120, 130, (c) => {
    const o = 0xe08a3c, d = 0xb8662a, l = 0xfbe3c4;
    ell(c, 60, 124, 46, 6, 0x2b2d70, 0.25);
    c.strokeStyle = css(o); c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); c.moveTo(92, 118); c.quadraticCurveTo(118, 104, 108, 76); c.stroke();
    ell(c, 60, 92, 36, 34, o); ell(c, 60, 104, 22, 20, l);
    ell(c, 58, 46, 30, 26, o);
    poly(c, [32, 36, 36, 8, 52, 26], o); poly(c, [84, 36, 80, 8, 64, 26], o);
    poly(c, [37, 30, 38, 16, 48, 26], 0xf0a8a0); poly(c, [79, 30, 78, 16, 68, 26], 0xf0a8a0);
    line(c, [44, 26, 46, 36], d, 4); line(c, [58, 22, 58, 34], d, 4); line(c, [72, 26, 70, 36], d, 4);
    ell(c, 58, 56, 14, 9, l);
    c.strokeStyle = css(0x3a2a24); c.lineWidth = 3; c.beginPath(); c.arc(46, 46, 5, 0.2, Math.PI - 0.2); c.stroke(); c.beginPath(); c.arc(70, 46, 5, 0.2, Math.PI - 0.2); c.stroke();
    circ(c, 58, 54, 3, 0xd86a7a);
    ell(c, 46, 120, 10, 6, l); ell(c, 72, 120, 10, 6, l);
  }, 0, 0, PROP_FINISH);
  canvasTex(scene, 'fishing.thermos', 60, 110, (c) => {
    rr(c, 10, 24, 40, 80, 10, 0xb83a44);
    for (let i = 0; i < 3; i++) { c.fillStyle = css(0x2f6b4f, 0.7); c.fillRect(10, 42 + i * 20, 40, 6); }
    rr(c, 14, 8, 32, 20, 6, 0x6a7a96); rr(c, 18, 2, 24, 10, 4, 0x8a9ab6);
    ell(c, 18, 60, 4, 30, 0xffffff, 0.3);
  }, 0, 0, PROP_FINISH);
}

export const sceneKey = (H: number) => `fishing.scene.${H}`;
export const slabKey = 'fishing.slab';

export function bakeScene(scene: Phaser.Scene, H: number, g: Geo): void {
  const { S, slabH } = g;
  canvasTex(scene, sceneKey(H), 720, H, (c) => {
    const rnd = rngFrom('fishing' + H);
    // dusk sky
    const sky = c.createLinearGradient(0, 0, 0, S - 120);
    [[0, '#1f2660'], [0.45, '#5a4a8e'], [0.8, '#d98a7e'], [1, '#ffc58a']].forEach(([o, col]) => sky.addColorStop(o as number, col as string));
    c.fillStyle = sky; c.fillRect(0, 0, 720, S - 100);
    for (let i = 0; i < 46; i++) circ(c, rnd() * 720, rnd() * (S - 260), 0.8 + rnd() * 1.4, 0xfff3d6, 0.35 + rnd() * 0.5);
    // far hills + firs
    c.fillStyle = css(0x4b4c86); c.beginPath(); c.moveTo(0, S - 120); c.bezierCurveTo(160, S - 190, 300, S - 130, 420, S - 175); c.bezierCurveTo(560, S - 210, 650, S - 140, 720, S - 170); c.lineTo(720, S - 90); c.lineTo(0, S - 90); c.fill();
    for (let i = 0; i < 12; i++) fir(c, 20 + i * 62 + rnd() * 20, S - 128 + rnd() * 14, 0.5 + rnd() * 0.25, true);
    // snowy bank + ice surface
    const bank = c.createLinearGradient(0, S - 130, 0, S - 90);
    bank.addColorStop(0, '#dfe8f7'); bank.addColorStop(1, '#b7c8e4'); c.fillStyle = bank;
    c.beginPath(); c.moveTo(0, S - 110); c.bezierCurveTo(200, S - 135, 480, S - 100, 720, S - 128); c.lineTo(720, S - 80); c.lineTo(0, S - 80); c.fill();
    const ice = c.createLinearGradient(0, S - 100, 0, S);
    ice.addColorStop(0, '#9fc0e2'); ice.addColorStop(0.6, '#d7e8f6'); ice.addColorStop(1, '#f0f6fc'); c.fillStyle = ice; c.fillRect(0, S - 100, 720, 100);
    for (let i = 0; i < 26; i++) { c.strokeStyle = css(0xffffff, 0.3); c.lineWidth = 1.5; const x = rnd() * 720, y = S - 90 + rnd() * 80; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 20 + rnd() * 60, y + (rnd() - 0.5) * 6); c.stroke(); }
    // dark water cross-section
    const w = c.createLinearGradient(0, S, 0, H);
    [[0, '#2a6a8a'], [0.08, '#2a6a8a'], [0.3, '#164a6c'], [0.65, '#0d2c4c'], [1, '#08182e']].forEach(([o, col]) => w.addColorStop(o as number, col as string));
    c.fillStyle = w; c.fillRect(0, S, 720, H - S);
    // sloping lake bed: shallow reeds (left) → deep dark pit (right)
    c.fillStyle = css(0x0a1d33); c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= 720; x += 20) c.lineTo(x, floorAt(g, x));
    c.lineTo(720, H); c.closePath(); c.fill();
    c.strokeStyle = css(0x2a5a7a, 0.5); c.lineWidth = 3; c.beginPath();
    for (let x = 0; x <= 720; x += 20) { if (x === 0) c.moveTo(x, floorAt(g, x)); else c.lineTo(x, floorAt(g, x)); }
    c.stroke();
    for (let i = 0; i < 22; i++) { const x = rnd() * 720; ell(c, x, floorAt(g, x) + 8 + rnd() * 16, 8 + rnd() * 16, 4 + rnd() * 5, 0x16365a, 0.8); }
    for (let i = 0; i < 20; i++) {
      const x = Math.pow(rnd(), 1.6) * 460, y0 = floorAt(g, x) + 4, hh = 70 + rnd() * 120;
      c.strokeStyle = css(rnd() < 0.5 ? 0x2d6a58 : 0x3f7f5a, 0.6); c.lineWidth = 4 + rnd() * 2;
      c.beginPath(); c.moveTo(x, y0); c.quadraticCurveTo(x + 22 * (rnd() - 0.5), y0 - hh / 2, x + 18 * (rnd() - 0.5), y0 - hh); c.stroke();
    }
    // a sunken snag in the deep
    line(c, [560, floorAt(g, 560) + 6, 610, floorAt(g, 610) - 60, 660, floorAt(g, 660) - 40], 0x1d2f40, 12, 0.9);
  });
  canvasTex(scene, slabKey, 720, slabH + 36, (c) => {
    const rnd = rngFrom('slab');
    const gr = c.createLinearGradient(0, 0, 0, slabH);
    gr.addColorStop(0, '#f2f8fd'); gr.addColorStop(0.3, '#cfe6f3'); gr.addColorStop(1, '#79aecb');
    c.fillStyle = gr; c.beginPath(); c.moveTo(0, 0); c.lineTo(720, 0); c.lineTo(720, slabH);
    for (let x = 720; x >= 0; x -= 24) c.lineTo(x, slabH + (rnd() < 0.3 ? 10 + rnd() * 24 : rnd() * 7));
    c.lineTo(0, slabH); c.closePath(); c.fill();
    c.fillStyle = css(0xffffff, 0.5); c.fillRect(0, 0, 720, 4);
    for (let i = 0; i < 16; i++) { c.strokeStyle = css(0xffffff, 0.35); c.lineWidth = 2; const x = rnd() * 720, y = 10 + rnd() * 30; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 40 + rnd() * 70, y + (rnd() - 0.5) * 8); c.stroke(); }
    for (let i = 0; i < 40; i++) circ(c, rnd() * 720, 6 + rnd() * (slabH - 8), 1.5 + rnd() * 2.5, 0xffffff, 0.35);
  }, 0, 0, PROP_FINISH);
}
