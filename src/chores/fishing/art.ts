/**
 * Ice-fishing art — baked ONCE at 1× (keys prefixed 'fishing.' are freed on exit by main.ts hygiene).
 *   scene: dusk sky, far firs, snowy bank, ice surface (top) + dark water cross-section (bottom)
 *   slab:  the side-view ice slab (the scene cuts a gap into it as the hole grows)
 *   fish:  glossy painted species textures facing right, float, lantern
 */
import { PAL, PROP_FINISH, canvasTex, circ, css, ell, fir, rngFrom, type Ctx } from '../../scenes/map/canvas';

export interface Geo { S: number; slabH: number; waterTop: number; floor: number; holeX: number; holeY: number }

export function geoFor(H: number): Geo {
  const S = Math.round(H * 0.36), slabH = 54;
  return { S, slabH, waterTop: S + slabH, floor: H - 40, holeX: 360, holeY: S - 40 };
}

export type Species = 'perch' | 'ruffe' | 'roach' | 'pike' | 'gold';
export const SPECIES: Species[] = ['perch', 'ruffe', 'roach', 'pike', 'gold'];

interface FishSpec {
  w: number; h: number; th: number;
  back: number; mid: number; belly: number; fin: number;
  bars?: number; spots?: number; spotC?: number; spiky?: boolean; pike?: boolean;
}
const SPEC: Record<Species, FishSpec> = {
  perch: { w: 200, h: 110, th: 0.4, back: 0x3c6b3a, mid: 0x9bb04a, belly: 0xf1e6a6, fin: 0xe2512f, bars: 6, spiky: true },
  ruffe: { w: 170, h: 96, th: 0.38, back: 0x6a5a34, mid: 0xa88f4c, belly: 0xe6d8a0, fin: 0x9c7a3a, spots: 16, spotC: 0x3d3220, spiky: true },
  roach: { w: 200, h: 104, th: 0.37, back: 0x5d7f9e, mid: 0xc4d3de, belly: 0xf4f7fb, fin: 0xe8504a },
  pike: { w: 300, h: 100, th: 0.27, back: 0x3d6b3a, mid: 0x7f9d4a, belly: 0xe9e3b0, fin: 0xb86a30, spots: 14, spotC: 0xe6d78a, pike: true },
  gold: { w: 190, h: 110, th: 0.4, back: 0xe59a1c, mid: 0xffcf43, belly: 0xfff0a8, fin: 0xff8a2a },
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
    // seabed + pebbles + reeds
    c.fillStyle = css(0x0a1d33); c.beginPath(); c.moveTo(0, H - 46); c.bezierCurveTo(180, H - 70, 420, H - 30, 720, H - 60); c.lineTo(720, H); c.lineTo(0, H); c.fill();
    for (let i = 0; i < 18; i++) ell(c, rnd() * 720, H - 30 + rnd() * 24, 8 + rnd() * 14, 4 + rnd() * 5, 0x16365a, 0.8);
    for (let i = 0; i < 14; i++) { const x = rnd() * 720, hh = 50 + rnd() * 90; c.strokeStyle = css(0x2d6a58, 0.55); c.lineWidth = 4; c.beginPath(); c.moveTo(x, H - 40); c.quadraticCurveTo(x + 18 * (rnd() - 0.5), H - 40 - hh / 2, x + 14 * (rnd() - 0.5), H - 40 - hh); c.stroke(); }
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
