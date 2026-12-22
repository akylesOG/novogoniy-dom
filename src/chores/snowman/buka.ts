import Phaser from 'phaser';
import { paint, css } from './art';
import { rng } from './geom';

/**
 * Бука (Buka) — an original little shaggy folklore bogey: round, dark blue-grey fur, big eyes, a long
 * striped knitted scarf and a cheeky grin. Painted once into canvas textures ('buka.*'), then assembled
 * from a few images so he can run, squash and kick. Style: docs/STYLE.md §10 (relief shade + paintFinish).
 */
type Ctx = CanvasRenderingContext2D;

const FUR = 0x56627f, FUR_D = 0x3a4560, FUR_L = 0x7886a6;
const STRIPES = [0xd8503f, 0xf3e3c0, 0xe9b44c, 0x4f8a8b];
const FINISH = { relief: { hi: 0.22, lo: 0.3, hiColor: 0xfff1da, loColor: 0x24285c, maxSeg: 36, rim: 4, shadowPx: 8, grain: 0.05 }, brush: 0.06, seed: 77 };

function ell(c: Ctx, x: number, y: number, rx: number, ry: number, col: string, rot = 0): void {
  c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); c.fill();
}

/** Round body with shaggy tufts around the edge. */
function furBlob(c: Ctx, cx: number, cy: number, r: number, seed: number, col: number): void {
  const rnd = rng(seed);
  c.fillStyle = css(col);
  c.beginPath();
  const n = 22;
  for (let i = 0; i <= n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const rr = i % 2 === 0 ? r * (1.08 + rnd() * 0.1) : r * 0.94;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr * 0.94;
    if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
  }
  c.closePath(); c.fill();
}

export function ensureBukaArt(scene: Phaser.Scene): void {
  // body + head in one round shaggy ball (100 wide, centre 0,0 ; r≈50)
  paint(scene, 'buka.body', -66, -66, 132, 132, 2, (c) => {
    // two small round ears
    ell(c, -36, -44, 13, 15, css(FUR_D), -0.4); ell(c, 36, -44, 13, 15, css(FUR_D), 0.4);
    ell(c, -36, -43, 7, 9, 'rgba(210,150,160,0.8)', -0.4); ell(c, 36, -43, 7, 9, 'rgba(210,150,160,0.8)', 0.4);
    furBlob(c, 0, 0, 50, 5, FUR);
    // lighter belly/face patch
    ell(c, 0, 8, 34, 28, css(FUR_L, 0.55));
    // eyes: big, white, a little uneven; mischievous brows
    for (const s of [-1, 1]) {
      ell(c, s * 18, -8, 14, 17, '#fffaf0');
      ell(c, s * 18 + s * -1, -6, 8, 10, '#1d2233');
      ell(c, s * 18 - 2, -10, 3, 3.5, '#ffffff');
      ell(c, s * 24, 22, 8, 5, 'rgba(240,140,150,0.55)');
    }
    c.strokeStyle = css(FUR_D); c.lineWidth = 4.5; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-32, -26); c.lineTo(-8, -20); c.stroke();       // cocked brows
    c.beginPath(); c.moveTo(32, -30); c.lineTo(8, -24); c.stroke();
    // small round nose
    ell(c, 0, 8, 5, 4, '#2a2233');
    // cheeky wide grin with a tooth
    c.fillStyle = '#2a1a26';
    c.beginPath(); c.moveTo(-20, 16); c.quadraticCurveTo(0, 38, 20, 14); c.quadraticCurveTo(0, 22, -20, 16); c.fill();
    c.fillStyle = '#fffaf0';
    c.beginPath(); c.moveTo(-4, 20); c.lineTo(5, 20); c.lineTo(3, 27); c.lineTo(-3, 27); c.closePath(); c.fill();
  }, FINISH);

  // scarf wrap (around the neck) and a long trailing tail
  const stripe = (c: Ctx, x0: number, w: number, h: number) => {
    let i = 0;
    for (let x = x0; x < x0 + w; x += 11, i++) { c.fillStyle = css(STRIPES[i % STRIPES.length]); c.fillRect(x, 0, 11.5, h); }
    c.strokeStyle = 'rgba(40,20,30,0.25)'; c.lineWidth = 1;
    for (let y = 3; y < h; y += 5) { c.beginPath(); c.moveTo(x0, y); c.lineTo(x0 + w, y); c.stroke(); }
  };
  paint(scene, 'buka.wrap', 0, 0, 96, 24, 2, (c) => {
    c.save(); c.beginPath(); c.roundRect(0, 0, 96, 24, 11); c.clip(); stripe(c, 0, 96, 24); c.restore();
  }, FINISH);
  paint(scene, 'buka.tail', 0, 0, 170, 22, 2, (c) => {
    c.save(); c.beginPath(); c.roundRect(0, 0, 170, 22, 6); c.clip(); stripe(c, 0, 170, 22); c.restore();
    c.fillStyle = css(0xf3e3c0);                                              // fringe
    for (let y = 2; y < 22; y += 5) c.fillRect(166, y, 5, 3);
  }, FINISH);
  paint(scene, 'buka.foot', -20, -12, 40, 24, 2, (c) => {
    furBlob(c, 0, 0, 13, 9, FUR_D); ell(c, 0, 0, 14, 10, css(FUR_D));
  }, FINISH);
}

export interface Buka {
  cont: Phaser.GameObjects.Container;
  /** squash/stretch + foot trot; call each frame while running. */
  trot(t: number): void;
  tail: Phaser.GameObjects.Image;
  feet: [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  body: Phaser.GameObjects.Image;
}

/** Origin = ground under his feet; faces right (flip with cont.scaleX). ~120 units tall. */
export function makeBuka(scene: Phaser.Scene, x: number, y: number, tint = 0xffffff): Buka {
  ensureBukaArt(scene);
  const tail = scene.add.image(-20, -44, 'buka.tail').setOrigin(0, 0.5).setScale(0.5).setTint(tint).setAngle(200);
  tail.setOrigin(1, 0.5).setAngle(-12).setPosition(-14, -42);
  const body = scene.add.image(0, -56, 'buka.body').setScale(0.5).setTint(tint);
  const wrap = scene.add.image(0, -26, 'buka.wrap').setScale(0.5).setTint(tint);
  const f1 = scene.add.image(-17, -8, 'buka.foot').setScale(0.5).setTint(tint);
  const f2 = scene.add.image(17, -8, 'buka.foot').setScale(0.5).setTint(tint);
  const cont = scene.add.container(x, y, [tail, f1, f2, body, wrap]);
  const trot = (t: number) => {
    f1.y = -8 - Math.max(0, Math.sin(t * 0.03)) * 9; f2.y = -8 - Math.max(0, -Math.sin(t * 0.03)) * 9;
    body.y = -56 - Math.abs(Math.sin(t * 0.03)) * 4;
    tail.angle = -12 + Math.sin(t * 0.02) * 10;
  };
  return { cont, trot, tail, feet: [f1, f2], body };
}
