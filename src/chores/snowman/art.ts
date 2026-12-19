import { PROP_FINISH, finishTex } from '../../scenes/map/canvas';
import type { FinishOpts } from '../../core/look';
import type { Kind } from './geom';

/**
 * Snowman art — all painted ONCE into canvas textures (keys 'snowman.*'), flat + 1 highlight + 1 shadow.
 * Items are drawn in "reference units" for a head radius of REF_RS (52) and displayed at scale s/RES.
 */
type Ctx = CanvasRenderingContext2D;

export const RES = 2.5;
export const BALL_R = 100;
export const BALL_RES = 2;

export function paint(scene: Phaser.Scene, key: string, x0: number, y0: number, w: number, h: number, res: number, draw: (c: Ctx) => void, finish?: FinishOpts): void {
  if (scene.textures.exists(key)) return;
  const ct = scene.textures.createCanvas(key, Math.ceil(w * res), Math.ceil(h * res));
  if (!ct) return;
  const c = ct.getContext();
  c.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
  draw(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  ct.refresh();
  if (finish) finishTex(scene, key, finish);
}

export const css = (n: number, a = 1) => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

function rr(c: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
function ell(c: Ctx, x: number, y: number, rx: number, ry: number, col: string, rot = 0): void {
  c.fillStyle = col;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
  c.fill();
}
function poly(c: Ctx, pts: number[], col: string): void {
  c.fillStyle = col;
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
  c.fill();
}
function line(c: Ctx, x0: number, y0: number, x1: number, y1: number, w: number, col: string): void {
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
}

// ── palette ─────────────────────────────────────────────────────────────────────────────────────
const SNOW = '#f7f9fd';
const COAL = '#2a2e3b';
const COAL_HI = '#545b72';
const CARROT = '#f28c28';
const CARROT_D = '#d56c19';
const CARROT_HI = '#ffb15a';
const TWIG = '#6f4329';
const TWIG_HI = '#8f5c3a';
const RED = '#d8434e';
const RED_D = '#b5323e';
const CREAM = '#fff4e2';
const ENAMEL = '#3f78b8';
const ENAMEL_D = '#2c5b92';
const ENAMEL_HI = '#6b9bd2';

// ── balls ───────────────────────────────────────────────────────────────────────────────────────
const lump = (a: number) => 1 + 0.022 * Math.sin(5 * a + 1) + 0.016 * Math.sin(9 * a + 2.2) + 0.01 * Math.sin(14 * a + 0.4);

/** 'snowman.ball' (rotating lumpy body) + 'snowman.shade' (fixed crescent shading) + 'snowman.shadow'. */
export function ensureBallArt(scene: Phaser.Scene): void {
  const R = BALL_R, P = 8;
  paint(scene, 'snowman.ball', -R - P, -R - P, 2 * (R + P), 2 * (R + P), BALL_RES, (c) => {
    c.fillStyle = SNOW;
    c.beginPath();
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * Math.PI * 2, r = R * lump(a);
      if (i) c.lineTo(Math.cos(a) * r, Math.sin(a) * r); else c.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    c.closePath();
    c.fill();
    // packed-snow chunks and dimples (they turn with the ball, so rolling reads)
    const spots: [number, number, number, number][] = [
      [-40, 22, 16, 9], [30, -46, 12, 7], [52, 30, 18, 8], [-12, -18, 9, 6], [-58, -30, 10, 6], [8, 62, 14, 6], [62, -8, 8, 5],
    ];
    spots.forEach(([x, y, rx, ry], i) => ell(c, x, y, rx, ry, css(0xb7c1e6, 0.28), i * 0.7));
    spots.forEach(([x, y, rx, ry], i) => ell(c, x - 2, y - 3, rx * 0.7, ry * 0.6, 'rgba(255,255,255,0.9)', i * 0.7));
    c.strokeStyle = css(0xb7c1e6, 0.35); c.lineWidth = 3; c.lineCap = 'round';
    for (const [x, y, a0] of [[-20, 40, 0.2], [40, -10, 2.1], [-50, -50, 4]] as const) {
      c.beginPath(); c.arc(x, y, 18, a0, a0 + 1.4); c.stroke();
    }
  });
  paint(scene, 'snowman.shade', -R - P, -R - P, 2 * (R + P), 2 * (R + P), BALL_RES, (c) => {
    // broad soft lavender crescent (bottom-right) + a darker rim inside it
    c.fillStyle = css(0xc3cbef, 0.55);
    c.beginPath(); c.arc(0, 0, R * 1.01, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'destination-out';
    c.beginPath(); c.arc(-R * 0.16, -R * 0.2, R * 0.94, 0, Math.PI * 2); c.fill();
    c.globalCompositeOperation = 'source-over';
    c.save();
    c.beginPath(); c.arc(0, 0, R * 1.01, 0, Math.PI * 2); c.clip();
    c.fillStyle = css(0x9ea8d6, 0.5);
    c.beginPath(); c.arc(0, 0, R * 1.02, 0, Math.PI * 2); c.arc(-R * 0.08, -R * 0.1, R * 0.97, 0, Math.PI * 2, true); c.fill();
    c.restore();
    // highlight
    ell(c, -R * 0.38, -R * 0.42, R * 0.26, R * 0.17, 'rgba(255,255,255,0.75)', -0.6);
    ell(c, -R * 0.56, -R * 0.16, R * 0.06, R * 0.05, 'rgba(255,255,255,0.8)');
  });
  paint(scene, 'snowman.shadow', -64, -20, 128, 40, 1, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 62);
    g.addColorStop(0, 'rgba(60,70,120,0.42)');
    g.addColorStop(0.6, 'rgba(60,70,120,0.2)');
    g.addColorStop(1, 'rgba(60,70,120,0)');
    c.save(); c.scale(1, 0.3); c.fillStyle = g; c.beginPath(); c.arc(0, 0, 62, 0, Math.PI * 2); c.fill(); c.restore();
  });
  paint(scene, 'snowman.brush', -32, -32, 64, 64, 1, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(-32, -32, 64, 64);
  });
}

// ── items ───────────────────────────────────────────────────────────────────────────────────────
export interface ItemArt { key: string; box: [number, number, number, number]; draw: (c: Ctx) => void }

const coalLump = (c: Ctx, r: number, seed: number) => {
  c.fillStyle = COAL;
  c.beginPath();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, k = r * (0.86 + 0.14 * Math.sin(seed + i * 2.3));
    if (i) c.lineTo(Math.cos(a) * k, Math.sin(a) * k); else c.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  c.closePath(); c.fill();
  ell(c, -r * 0.3, -r * 0.35, r * 0.32, r * 0.2, COAL_HI, -0.5);
};

export const ITEM_ART: Record<Kind, ItemArt> = {
  nose: {
    key: 'snowman.nose', box: [-6, -14, 72, 28],
    draw: (c) => {
      c.fillStyle = CARROT;
      c.beginPath();
      c.moveTo(0, -10); c.quadraticCurveTo(30, -7, 62, 0); c.quadraticCurveTo(30, 8, 0, 10);
      c.quadraticCurveTo(-5, 0, 0, -10); c.fill();
      c.fillStyle = CARROT_D;
      c.beginPath(); c.moveTo(0, 2); c.quadraticCurveTo(30, 5, 62, 0); c.quadraticCurveTo(30, 8, 0, 10); c.quadraticCurveTo(-3, 6, 0, 2); c.fill();
      c.fillStyle = CARROT_HI;
      c.beginPath(); c.moveTo(4, -7); c.quadraticCurveTo(24, -6, 40, -3); c.quadraticCurveTo(24, -3, 4, -4); c.fill();
      for (const x of [14, 28, 42]) line(c, x, -6 + x * 0.08, x + 2, -2 + x * 0.05, 1.6, CARROT_D);
    },
  },
  coal: {
    key: 'snowman.coal', box: [-11, -11, 22, 22],
    draw: (c) => coalLump(c, 9, 1),
  },
  arm: {
    key: 'snowman.arm', box: [-6, -44, 132, 76],
    draw: (c) => {
      c.lineCap = 'round'; c.lineJoin = 'round';
      const stroke = (pts: number[], w: number, col: string) => {
        c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(pts[0], pts[1]);
        for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
        c.stroke();
      };
      stroke([0, 0, 40, -3, 76, 2, 112, 0], 7, TWIG);
      stroke([62, 0, 82, -22, 90, -30], 4.5, TWIG);
      stroke([82, -22, 96, -24], 3, TWIG);
      stroke([30, -2, 44, 14, 52, 22], 4, TWIG);
      stroke([112, 0, 122, -12], 3.5, TWIG);
      stroke([112, 0, 124, 4], 3.5, TWIG);
      stroke([104, 1, 110, 14], 3, TWIG);
      stroke([4, -2, 40, -5, 74, -1, 108, -2], 2.2, TWIG_HI);
      // a bit of snow on the branch
      ell(c, 50, -6, 8, 3, 'rgba(250,252,255,0.95)');
      ell(c, 84, -25, 5, 2.4, 'rgba(250,252,255,0.95)', -0.6);
    },
  },
  hat: {
    key: 'snowman.hat', box: [-46, -60, 92, 66],
    draw: (c) => {
      // upside-down enamel bucket (ведро): wide rim on the head, narrow bottom up top
      const body = [-38, 0, -27, -48, 27, -48, 38, 0];
      poly(c, body, ENAMEL);
      poly(c, [8, 0, 18, -48, 27, -48, 38, 0], ENAMEL_D);
      poly(c, [-30, -4, -22, -44, -15, -44, -21, -4], ENAMEL_HI);
      ell(c, 0, -48, 27, 6, ENAMEL_HI);
      ell(c, 0, -48, 22, 4, '#8fb5e0');
      rr(c, -41, -6, 82, 10, 5); c.fillStyle = ENAMEL_D; c.fill();
      rr(c, -41, -6, 82, 4, 2); c.fillStyle = ENAMEL; c.fill();
      // little flower decal + an enamel chip
      ell(c, -3, -24, 7, 7, CREAM);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; ell(c, -3 + Math.cos(a) * 5, -24 + Math.sin(a) * 5, 3.4, 3.4, RED); }
      ell(c, -3, -24, 2.6, 2.6, '#f2c14e');
      ell(c, 20, -12, 3, 2, '#1d2f4a');
      // handle drooping to the side
      c.strokeStyle = '#8796ad'; c.lineWidth = 2.6; c.beginPath();
      c.moveTo(-33, -22); c.quadraticCurveTo(-50, -4, -36, 6); c.stroke();
      ell(c, -33, -22, 3, 3, '#5d6a80');
      // snow on top
      ell(c, 2, -51, 18, 5, 'rgba(250,252,255,1)');
      ell(c, -8, -54, 8, 4, 'rgba(250,252,255,1)');
    },
  },
  scarf: {
    key: 'snowman.scarf', box: [-62, -18, 124, 100],
    draw: (c) => {
      const stripes = (x: number, y: number, w: number, h: number) => {
        c.fillStyle = CREAM;
        for (let i = 1; i < 4; i++) c.fillRect(x + 2, y + (h * i) / 4 - 2.5, w - 4, 5);
      };
      // tail (hangs on the right side)
      c.save();
      c.translate(26, 6); c.rotate(-0.14);
      rr(c, 0, 0, 24, 64, 7); c.fillStyle = RED; c.fill();
      c.save(); c.beginPath(); rr(c, 0, 0, 24, 64, 7); c.clip(); stripes(0, 6, 24, 52); c.fillStyle = RED_D; c.fillRect(16, 0, 8, 64); c.restore();
      for (let i = 0; i < 5; i++) line(c, 3 + i * 4.5, 64, 3 + i * 4.5, 73, 2.6, RED);
      c.restore();
      // band around the neck (slightly bent)
      c.fillStyle = RED;
      c.beginPath();
      c.moveTo(-56, -6); c.quadraticCurveTo(0, 6, 56, -6); c.lineTo(56, 10); c.quadraticCurveTo(0, 24, -56, 10);
      c.quadraticCurveTo(-62, 2, -56, -6); c.fill();
      c.fillStyle = RED_D;
      c.beginPath(); c.moveTo(-56, 6); c.quadraticCurveTo(0, 19, 56, 6); c.lineTo(56, 10); c.quadraticCurveTo(0, 24, -56, 10); c.fill();
      // knit stitches
      c.strokeStyle = css(0xffffff, 0.35); c.lineWidth = 1.6;
      for (let x = -48; x <= 48; x += 8) {
        const y = 2 + (1 - (x / 56) ** 2) * 6;
        c.beginPath(); c.moveTo(x - 3, y - 3); c.lineTo(x, y); c.lineTo(x + 3, y - 3); c.stroke();
      }
      // knot
      ell(c, 30, 6, 11, 10, RED);
      ell(c, 33, 9, 6, 5, RED_D);
    },
  },
  mitten: {
    key: 'snowman.mitten', box: [-20, -24, 40, 48],
    draw: (c) => {
      c.fillStyle = RED;
      c.beginPath(); rr(c, -11, -18, 24, 30, 11); c.fill();
      c.beginPath(); c.ellipse(-12, -2, 6, 9, -0.5, 0, Math.PI * 2); c.fill();
      ell(c, 7, -6, 4, 9, RED_D, 0.1);
      rr(c, -12, 10, 26, 10, 4); c.fillStyle = CREAM; c.fill();
      // tiny snowflake
      c.strokeStyle = CREAM; c.lineWidth = 1.6; c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI;
        c.beginPath(); c.moveTo(1 - Math.cos(a) * 5, -4 - Math.sin(a) * 5); c.lineTo(1 + Math.cos(a) * 5, -4 + Math.sin(a) * 5); c.stroke();
      }
    },
  },
  broom: {
    key: 'snowman.broom', box: [-26, -206, 52, 212],
    draw: (c) => {
      // stick
      rr(c, -4, -204, 8, 160, 4); c.fillStyle = '#b07a4a'; c.fill();
      rr(c, -4, -204, 3, 160, 2); c.fillStyle = '#c99566'; c.fill();
      // twig bundle (метла)
      const tw = '#8a5a3c', tw2 = '#a8744e', tw3 = '#6f4329';
      poly(c, [-7, -60, 7, -60, 22, 0, -22, 0], tw2);
      c.lineCap = 'round';
      for (let i = -5; i <= 5; i++) {
        line(c, i * 1.2, -58, i * 4.2, 2 + Math.abs(i) * -0.6, 1.8, i % 2 ? tw : tw3);
      }
      line(c, -20, -2, -25, 4, 1.6, tw3); line(c, 20, -2, 25, 5, 1.6, tw3);
      // red binding
      rr(c, -9, -56, 18, 6, 3); c.fillStyle = RED; c.fill();
      rr(c, -10, -40, 20, 5, 2.5); c.fillStyle = RED_D; c.fill();
      ell(c, 0, -206, 6, 3, 'rgba(250,252,255,1)');
    },
  },
};

export function ensureItemArt(scene: Phaser.Scene): void {
  for (const a of Object.values(ITEM_ART)) {
    const [x, y, w, h] = a.box;
    paint(scene, a.key, x, y, w, h, RES, a.draw, PROP_FINISH);
  }
}

/** Phaser origin for an item texture: the reference point (0, 0) inside its box. */
export function itemOrigin(k: Kind): [number, number] {
  const [x, y, w, h] = ITEM_ART[k].box;
  return [-x / w, -y / h];
}

// ── props: sled + coal bowl ──────────────────────────────────────────────────────────────────────

/** Soviet kids' sled (санки): curled metal runners + colored slats. Local: seat top-left (0,0), length L. */
export function ensureSled(scene: Phaser.Scene, L: number): string {
  const key = `snowman.sled.${L}`;
  paint(scene, key, -40, -20, L + 80, 110, 2, (c) => {
    const metal = '#5c6c8a', metalHi = '#8a9ab8';
    // shadow on snow
    ell(c, L / 2, 82, L / 2 + 30, 12, 'rgba(70,80,130,0.22)');
    // runners
    c.lineCap = 'round'; c.lineJoin = 'round';
    for (const [dy, col, w] of [[0, metal, 9], [-2, metalHi, 3]] as const) {
      c.strokeStyle = col; c.lineWidth = w;
      c.beginPath(); c.moveTo(10, 72 + dy); c.lineTo(L - 4, 72 + dy);
      c.bezierCurveTo(L + 26, 72 + dy, L + 34, 50 + dy, L + 22, 30 + dy); c.stroke();
    }
    // legs
    for (let i = 0; i < 4; i++) {
      const x = 40 + (i * (L - 80)) / 3;
      line(c, x, 22, x - 8, 70, 7, metal);
      line(c, x - 2, 24, x - 9, 66, 2.5, metalHi);
    }
    // frame
    rr(c, -4, 12, L + 8, 14, 7); c.fillStyle = '#8a5a3c'; c.fill();
    rr(c, -4, 12, L + 8, 5, 3); c.fillStyle = '#a8744e'; c.fill();
    // slats (red / yellow / green, like the classic ones)
    const cols = ['#d8434e', '#f2c14e', '#4f8f5f'];
    const n = 9, gap = 6, sw = (L - gap * (n - 1)) / n;
    for (let i = 0; i < n; i++) {
      const x = i * (sw + gap);
      rr(c, x, -2, sw, 20, 5); c.fillStyle = cols[i % 3]; c.fill();
      rr(c, x, -2, sw, 6, 3); c.fillStyle = 'rgba(255,255,255,0.28)'; c.fill();
    }
    // snow on the front bar
    ell(c, L + 18, 30, 10, 4, 'rgba(250,252,255,1)');
  });
  return key;
}

export function ensureBowl(scene: Phaser.Scene): string {
  const key = 'snowman.bowl';
  paint(scene, key, -56, -34, 112, 64, RES, (c) => {
    // coal heap
    const lumps: [number, number, number][] = [[-30, -6, 10], [-14, -12, 11], [4, -16, 12], [22, -10, 11], [34, -4, 9], [-22, -20, 9], [12, -26, 9], [-4, -24, 8]];
    lumps.forEach(([x, y, r], i) => { c.save(); c.translate(x, y); coalLump(c, r, i * 1.7); c.restore(); });
    // white enamel bowl with a blue rim
    c.fillStyle = '#eef2f8';
    c.beginPath(); c.moveTo(-50, -4); c.quadraticCurveTo(-44, 26, 0, 26); c.quadraticCurveTo(44, 26, 50, -4); c.closePath(); c.fill();
    c.fillStyle = '#cfd8e8';
    c.beginPath(); c.moveTo(12, 24); c.quadraticCurveTo(44, 22, 50, -4); c.lineTo(40, -4); c.quadraticCurveTo(36, 18, 12, 24); c.fill();
    rr(c, -52, -8, 104, 8, 4); c.fillStyle = ENAMEL; c.fill();
    ell(c, -24, 10, 5, 5, RED); ell(c, -24, 10, 2, 2, '#f2c14e');
    ell(c, -12, 14, 3.4, 3.4, RED);
  });
  return key;
}
