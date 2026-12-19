import Phaser from 'phaser';
import type { DayPhase } from '../../core/clock';
import { FOCAL, H, PALETTES, W, lerpColor } from '../../core/style';
import type { HubLayout } from './layout';
import { type FinishOpts } from '../../core/look';
import { bake, EXTERIOR_TINT, poly, rrect, type G } from './paint';

const SNOW = FOCAL.snow;
const SNOW_SH = 0xcfdced;
const SNOW_SH2 = 0xb7c8de;
const WOOD = 0x9b6442;
const WOOD_D = 0x6f4329;
const PICKET = 0xa8744e;

const PROP_FINISH: FinishOpts = {
  relief: { hi: 0.24, lo: 0.32, hiColor: 0xfff1da, loColor: 0x2b2d70, maxSeg: 40, rim: 5, shadowPx: 12, grain: 0.04 },
  brush: 0.05,
  seed: 21,
};
const GROUND_FINISH: FinishOpts = {
  relief: { hi: 0.22, lo: 0.3, hiColor: 0xffffff, loColor: 0x5a6fb8, maxSeg: 46, rim: 4, shadowPx: 10, grain: 0.03 },
  // snow is blue in shade: the near foreground sinks into cool violet-blue, the area around the house stays light
  gradient: { stops: [[0, '#fff'], [0.3, 'rgb(246,248,255)'], [0.62, 'rgb(212,224,248)'], [1, 'rgb(170,190,232)']], angle: 90 },
  brush: 0.05,
  seed: 33,
};

/** Depth for something standing on the yard at ground y (y-sorted band 200..600). */
export const yardDepth = (L: HubLayout, y: number) => 200 + Math.max(0, y - L.groundY) * 0.5;

/** Path centerline: porch → gate → out of the picture. */
function pathPoints(L: HubLayout): Phaser.Math.Vector2[] {
  const Y = (f: number) => L.groundY + L.yardH * f;
  const spline = new Phaser.Curves.Spline([
    L.porch.x, L.porch.y,
    604, Y(0.2),
    500, Y(0.42),
    L.gateX, L.fenceY,
    L.gateX - 16, H + 10,
  ]);
  return spline.getPoints(40);
}

function pathPolygon(L: HubLayout, widen = 0): number[] {
  const pts = pathPoints(L);
  const left: number[] = [], right: number[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len, ny = dx / len;
    const t = (p.y - L.groundY) / (H - L.groundY);
    const w = (30 + t * 34 + widen) ;
    left.push(p.x + nx * w, p.y + ny * w);
    right.unshift(p.x - nx * w, p.y - ny * w);
  });
  return [...left, ...right];
}

export function groundTint(phase: DayPhase): number {
  // never pure white: a whisper of blue in daylight so props read against the snow
  return lerpColor(lerpColor(PALETTES[phase].snowTint, EXTERIOR_TINT[phase], 0.5), 0xd4e0ef, 0.25);
}

/** Snow field the house stands on, incl. the path (snowy or shoveled). */
export function drawGround(scene: Phaser.Scene, L: HubLayout, phase: DayPhase, shoveled: boolean): Phaser.GameObjects.Image {
  const top = L.groundY - 30;
  const key = `hub.ground.${L.h}.${shoveled ? 'clear' : 'snowy'}`;
  const img = bake(scene, key, 0, top, W, H - top, (g) => {
    // main field with a soft wavy top
    g.fillStyle(SNOW, 1);
    g.beginPath();
    g.moveTo(0, L.groundY - 4);
    for (let x = 0; x <= W; x += 40) g.lineTo(x, L.groundY - 6 - 8 * Math.sin(x * 0.021 + 1.2));
    g.lineTo(W, H);
    g.lineTo(0, H);
    g.closePath();
    g.fillPath();
    for (let x = 0; x <= W; x += 46) { g.fillStyle(SNOW, 1); g.fillCircle(x, L.groundY - 4 - 6 * Math.sin(x * 0.03), 18); }
    // drifts piled against the house foundation
    g.fillStyle(SNOW_SH, 1);
    g.fillEllipse((L.houseX0 + L.houseX1) / 2, L.groundY + 10, L.houseX1 - L.houseX0 + 60, 26);
    g.fillStyle(SNOW, 1);
    for (let x = L.houseX0 - 10; x < L.houseX1 + 20; x += 36) g.fillCircle(x, L.groundY - 2 + ((x / 36) % 2) * 3, 16);
    // soft blue shadow bands for depth
    g.fillStyle(SNOW_SH, 0.6);
    g.fillEllipse(W * 0.3, L.groundY + L.yardH * 0.5, W * 1.0, 40);
    g.fillStyle(SNOW_SH, 0.7);
    g.fillEllipse(W * 0.5, L.fenceY + 14, W * 1.4, 36);
    // outside: soft mounds and a sled run curving away down-left
    const oy = L.fenceY + (H - L.fenceY) * 0.55;
    g.fillStyle(SNOW_SH, 0.8);
    g.fillEllipse(110, oy + 26, 300, 46);
    g.fillEllipse(640, oy + 36, 260, 40);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(100, oy + 18, 290, 40);
    g.fillEllipse(650, oy + 28, 250, 34);
    // the path
    const poly2 = pathPolygon(L);
    if (shoveled) {
      poly(g, pathPolygon(L, 10), SNOW_SH2);
      poly(g, poly2, 0xbac6d8);
      // trodden texture
      const pts = pathPoints(L);
      pts.forEach((p, i) => {
        if (i % 3) return;
        g.fillStyle(0xa9b6ca, 0.8);
        g.fillEllipse(p.x + ((i * 13) % 17) - 8, p.y, 14, 5);
      });
      // snow piles at the sides
      pts.forEach((p, i) => {
        if (i % 2 || i > 36) return;
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
        const nx = -dy / len, ny = dx / len;
        const t = (p.y - L.groundY) / (H - L.groundY);
        const w = 40 + t * 36;
        for (const s of [-1, 1]) {
          const x = p.x + nx * w * s, y = p.y + ny * w * s;
          g.fillStyle(SNOW_SH, 1);
          g.fillCircle(x + 2, y + 3, 13 + t * 6);
          g.fillStyle(SNOW, 1);
          g.fillCircle(x, y, 12 + t * 6);
        }
      });
    } else {
      // fresh snow blanket: the path is only a soft raised ribbon with a blue shadow edge
      const pts = pathPoints(L);
      poly(g, pathPolygon(L, 6).map((v, i) => (i % 2 ? v + 5 : v)), SNOW_SH);
      poly(g, pathPolygon(L, 4), SNOW);
      pts.forEach((p, i) => {
        if (i % 3 || i > 38) return;
        const t = (p.y - L.groundY) / (H - L.groundY);
        g.fillStyle(0xffffff, 1);
        g.fillEllipse(p.x - 8 + ((i * 7) % 11), p.y - 2, 26 + t * 30, 7 + t * 5);
      });
    }
  }, GROUND_FINISH);
  img.setDepth(150).setTint(groundTint(phase));
  return img;
}

function fence(g: G, L: HubLayout): void {
  const y = L.fenceY;
  const gap = 52;
  const runs: [number, number][] = [[-10, L.gateX - gap], [L.gateX + gap, W + 10]];
  for (const [x0, x1] of runs) {
    rrect(g, x0, y - 40, x1 - x0, 8, 4, WOOD_D);
    rrect(g, x0, y - 18, x1 - x0, 8, 4, WOOD_D);
    for (let x = x0 + 6; x < x1 - 8; x += 22) {
      const hgt = 52 + ((x * 7) % 7);
      poly(g, [x, y, x, y - hgt + 6, x + 7, y - hgt, x + 14, y - hgt + 6, x + 14, y], PICKET);
      g.fillStyle(0xc08a60, 1);
      g.fillRect(x + 2, y - hgt + 8, 3, hgt - 10);
      g.fillStyle(SNOW, 1);
      g.fillCircle(x + 7, y - hgt + 2, 7);
    }
    // snow along the rails
    for (let x = x0; x < x1; x += 14) { g.fillStyle(SNOW, 1); g.fillCircle(x, y - 42, 4); }
  }
  // gate posts with snow caps and an open gate leaf
  for (const s of [-1, 1]) {
    const px = L.gateX + s * gap;
    rrect(g, px - 10, y - 78, 20, 80, 5, WOOD_D);
    rrect(g, px - 8, y - 78, 12, 80, 4, WOOD);
    g.fillStyle(SNOW, 1);
    g.fillCircle(px, y - 80, 12);
  }
  // open leaf, swung inwards on the right post (foreshortened)
  const hx = L.gateX + gap + 8;
  poly(g, [hx, y - 62, hx + 30, y - 72, hx + 30, y - 16, hx, y - 6], WOOD_D);
  poly(g, [hx + 3, y - 58, hx + 27, y - 66, hx + 27, y - 20, hx + 3, y - 11], PICKET);
  // drifts at the fence foot
  for (let x = 0; x < W; x += 30) {
    if (Math.abs(x - L.gateX) < gap - 6) continue;
    g.fillStyle(SNOW, 1);
    g.fillCircle(x, y + 2, 12 + ((x * 3) % 7));
  }
}

function sled(g: G, cx: number, by: number): void {
  // Soviet kids' sled: slats on bent runners, with a rope
  g.lineStyle(5, 0x8a96a8, 1);
  g.beginPath();
  g.moveTo(cx - 64, by);
  g.lineTo(cx + 40, by);
  g.arc(cx + 40, by - 16, 16, Math.PI / 2, -Math.PI / 2, true);
  g.strokePath();
  g.lineStyle(4, 0x8a96a8, 1);
  for (const x of [cx - 46, cx - 8, cx + 28]) g.lineBetween(x, by, x, by - 18);
  for (let i = 0; i < 5; i++) {
    rrect(g, cx - 60 + i * 21, by - 26, 17, 10, 3, i % 2 ? 0xd8434e : 0xe25560);
    g.fillStyle(0xffffff, 0.35);
    g.fillRect(cx - 58 + i * 21, by - 25, 12, 2);
  }
  rrect(g, cx - 62, by - 18, 104, 4, 2, WOOD_D);
  g.lineStyle(3, 0xe9d9b8, 1);
  g.beginPath();
  g.moveTo(cx + 54, by - 22);
  g.lineTo(cx + 74, by - 6);
  g.lineTo(cx + 90, by + 4);
  g.strokePath();
}

function shovel(g: G, cx: number, by: number): void {
  // pile + wooden snow shovel stuck into it
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(cx + 2, by - 4, 70, 30);
  rrect(g, cx - 4, by - 108, 8, 84, 4, WOOD);
  rrect(g, cx - 12, by - 112, 24, 8, 4, WOOD_D);
  poly(g, [cx - 24, by - 34, cx + 24, by - 38, cx + 22, by + 2, cx - 22, by + 4], 0x5e8fc6);
  poly(g, [cx - 22, by - 32, cx - 6, by - 34, cx - 8, by + 2, cx - 20, by + 3], 0x7aa8d8);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(cx, by - 2, 64, 22);
  g.fillCircle(cx - 20, by - 6, 10);
  g.fillCircle(cx + 18, by - 4, 9);
}

function snowballPile(g: G, cx: number, by: number): void {
  // low half-built fort wall + a pyramid of snowballs
  for (let i = 0; i < 4; i++) {
    rrect(g, cx - 66 + i * 30, by - 30, 30, 28, 9, SNOW_SH2);
    rrect(g, cx - 66 + i * 30, by - 32, 28, 25, 9, SNOW);
    rrect(g, cx - 62 + i * 30, by - 30, 18, 5, 2.5, 0xffffff);
  }
  for (let i = 0; i < 2; i++) {
    rrect(g, cx - 50 + i * 30, by - 56, 28, 24, 9, SNOW_SH2);
    rrect(g, cx - 50 + i * 30, by - 58, 26, 21, 9, SNOW);
    rrect(g, cx - 46 + i * 30, by - 56, 16, 5, 2.5, 0xffffff);
  }
  const ball = (x: number, y: number) => { g.fillStyle(SNOW_SH2, 1); g.fillCircle(x + 1.5, y + 1.5, 9); g.fillStyle(SNOW, 1); g.fillCircle(x, y, 9); };
  [[48, -8], [66, -8], [57, -22]].forEach(([dx, dy]) => ball(cx + dx, by + dy));
}

function snowdrift(g: G, cx: number, by: number): void {
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(cx, by, 170, 40);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(cx - 10, by - 6, 150, 34);
  g.fillCircle(cx - 40, by - 14, 22);
  g.fillCircle(cx + 18, by - 18, 26);
  g.fillStyle(0xffffff, 1);
  g.fillEllipse(cx + 10, by - 34, 30, 9);
  g.fillEllipse(cx - 46, by - 28, 22, 7);
  // a little starter snowball
  g.fillStyle(SNOW_SH2, 1);
  g.fillCircle(cx + 62, by + 2, 15);
  g.fillStyle(SNOW, 1);
  g.fillCircle(cx + 60, by, 15);
}

function streetLamp(g: G, x: number, by: number): void {
  rrect(g, x - 4, by - 150, 8, 150, 3, 0x3c4458);
  rrect(g, x - 10, by - 12, 20, 12, 4, 0x3c4458);
  rrect(g, x - 14, by - 176, 28, 8, 4, 0x3c4458);
  poly(g, [x - 16, by - 176, x, by - 192, x + 16, by - 176], 0x3c4458);
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x, by - 190, 22, 8);
  // glass is drawn lit by the scene (untinted)
}

function sparklerDrift(g: G, cx: number, by: number): void {
  g.fillStyle(SNOW_SH, 1);
  g.fillEllipse(cx, by, 110, 32);
  // sparkler sticks
  g.lineStyle(3, 0x9aa3b4, 1);
  [[-18, -64, -10], [0, -76, 0], [16, -60, 12]].forEach(([dx, h, lean]) => g.lineBetween(cx + dx, by - 8, cx + dx + lean, by + h));
  g.lineStyle(5, 0x5a5f6e, 1);
  [[-18, -64, -10], [0, -76, 0], [16, -60, 12]].forEach(([dx, h, lean]) => g.lineBetween(cx + dx + lean * 0.7, by + h * 0.7, cx + dx + lean, by + h));
  g.fillStyle(SNOW, 1);
  g.fillEllipse(cx - 4, by - 4, 100, 26);
  // a tiny gift box beside
  rrect(g, cx + 28, by - 26, 26, 22, 4, FOCAL.ornamentRed);
  g.fillStyle(FOCAL.gold, 1);
  g.fillRect(cx + 39, by - 26, 4, 22);
  g.fillRect(cx + 28, by - 17, 26, 4);
}

function woodpile(g: G, x0: number, by: number): void {
  rrect(g, x0 - 4, by - 76, 74, 10, 4, WOOD_D);
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 4 - (row === 3 ? 1 : 0); i++) {
      const x = x0 + 9 + i * 17 + (row % 2) * 8, y = by - 8 - row * 16;
      g.fillStyle(WOOD_D, 1); g.fillCircle(x + 1, y + 1, 8.5);
      g.fillStyle(0xd9a36c, 1); g.fillCircle(x, y, 8);
      g.fillStyle(0xae7442, 1); g.fillCircle(x, y, 2.5);
    }
  }
  g.fillStyle(SNOW, 1);
  g.fillEllipse(x0 + 34, by - 70, 84, 16);
  g.fillCircle(x0 + 10, by - 70, 9);
  g.fillCircle(x0 + 52, by - 72, 10);
}

function smallFir(g: G, cx: number, by: number, s: number): void {
  rrect(g, cx - 4 * s, by - 14 * s, 8 * s, 14 * s, 2, WOOD_D);
  const tiers = [[0, 60, 46], [-30, 46, 40], [-56, 30, 34]];
  for (const [dy, w, h] of tiers) {
    const y = by - 10 * s + dy * s;
    poly(g, [cx - (w / 2) * s, y, cx, y - h * s, cx + (w / 2) * s, y], 0x2a5e48);
    poly(g, [cx - (w / 2) * s + 4, y - 2, cx - 2, y - h * s + 6, cx - 2, y - 2], 0x3f7a5a);
    g.fillStyle(SNOW, 1);
    g.fillEllipse(cx - (w / 8) * s, y - 3 * s, (w * 0.7) * s, 7 * s);
  }
  g.fillStyle(SNOW, 1);
  g.fillCircle(cx, by - 92 * s, 5 * s);
}

export interface YardProps { lampGlass: { x: number; y: number }; birdPost: { x: number; y: number } }

/** Static yard props (fence, sled, shovel, fort, drift, lamp…), y-sorted, tinted for the phase. */
export function drawYardProps(scene: Phaser.Scene, L: HubLayout, phase: DayPhase, shoveled: boolean): YardProps {
  const tint = EXTERIOR_TINT[phase];
  const r = L.rects;
  const bottom = (id: string) => r[id].y + r[id].h;
  const midx = (id: string) => r[id].x + r[id].w / 2;
  const put = (key: string, x: number, y: number, w: number, h: number, baseY: number, draw: (g: G) => void) =>
    bake(scene, `hub.${key}.${L.h}`, x, y, w, h, draw, PROP_FINISH).setDepth(yardDepth(L, baseY)).setTint(tint);

  put('fence', 0, L.fenceY - 96, W, 112, L.fenceY, (g) => fence(g, L));
  const sb = bottom('sled') - 10, sx = midx('sled');
  put('sled', sx - 80, sb - 50, 180, 62, sb, (g) => sled(g, sx, sb));
  const shx = 664, shb = r.shovel.y + r.shovel.h - 6;
  if (!shoveled) put('shovel', shx - 40, shb - 116, 80, 128, shb, (g) => shovel(g, shx, shb));
  else put('shovelDone', shx + 4 - 40, shb - 116, 80, 128, shb, (g) => shovel(g, shx + 4, shb));
  const fb = bottom('snowball') - 8, fx = midx('snowball');
  put('fort', fx - 80, fb - 76, 170, 86, fb, (g) => snowballPile(g, fx, fb));
  const db = bottom('snowman') - 4, dx = midx('snowman');
  put('drift', dx - 90, db - 48, 200, 72, db - 40, (g) => snowdrift(g, dx, db));
  const lx = midx('finale') + 30, lb = bottom('finale') - 4;
  put('lamp', lx - 20, lb - 200, 40, 204, lb, (g) => streetLamp(g, lx, lb));
  const spb = bottom('sparklers') - 8, spx = midx('sparklers');
  put('sparklers', spx - 60, spb - 90, 124, 110, spb, (g) => sparklerDrift(g, spx, spb));
  put('woodpile', 0, L.groundY - 90, 80, 100, L.groundY - 30, (g) => woodpile(g, 4, L.groundY + 4));
  put('firL', 0, L.fenceY - 130, 70, 136, L.fenceY - 4, (g) => smallFir(g, 30, L.fenceY - 2, 1.25));
  put('firR', 650, L.fenceY - 110, 70, 124, L.fenceY + 8, (g) => smallFir(g, 692, L.fenceY + 10, 1.05));
  return { lampGlass: { x: lx, y: lb - 160 }, birdPost: { x: L.gateX + 52, y: L.fenceY - 92 } };
}
