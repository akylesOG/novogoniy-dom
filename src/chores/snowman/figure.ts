import Phaser from 'phaser';
import { BALL_R, BALL_RES, RES, ensureBallArt, ensureItemArt, itemOrigin } from './art';
import { geom, type Geom, type Kind, type Spot } from './geom';

/**
 * A snowman figure = Container at the base of the big ball with three layers:
 *   back  (twig arms, broom) · balls (big, medium, small) · front (scarf, coal, nose, hat, mitten).
 * Used by the chore scene (after stacking / when revisiting) and by the hub mini (scaled down).
 */

/** Paint order inside the front layer (and back layer) — lower is further back. */
const RANK: Record<Kind, number> = { arm: 1, broom: 5, scarf: 10, coal: 20, nose: 30, hat: 40, mitten: 50 };
const BACK: Kind[] = ['arm'];

/** Visual centre of an item relative to its origin, in reference units (×s), for its unmirrored art. */
export const CENTER: Record<Kind, [number, number]> = {
  nose: [28, 0], coal: [0, 0], arm: [56, -6], hat: [0, -26], scarf: [0, 8], mitten: [0, 0], broom: [0, -100],
};
/** Touch radius in reference units (×s). */
export const HIT_R: Record<Kind, number> = { nose: 34, coal: 15, arm: 52, hat: 42, scarf: 50, mitten: 24, broom: 46 };

export interface BallView { cont: Phaser.GameObjects.Container; body: Phaser.GameObjects.Image; shade: Phaser.GameObjects.Image }

/** One snowball (centre origin): rotating lumpy body + fixed shading. */
export function makeBall(scene: Phaser.Scene, r: number, rot: number, tint: number): BallView {
  ensureBallArt(scene);
  const body = scene.add.image(0, 0, 'snowman.ball').setTint(tint).setRotation(rot);
  const shade = scene.add.image(0, 0, 'snowman.shade');
  const cont = scene.add.container(0, 0, [body, shade]);
  sizeBall({ cont, body, shade }, r);
  return { cont, body, shade };
}

export function sizeBall(b: BallView, r: number): void {
  const k = r / BALL_R / BALL_RES;
  b.body.setScale(k);
  b.shade.setScale(k);
}

export function itemImage(scene: Phaser.Scene, k: Kind, tint: number): Phaser.GameObjects.Image {
  ensureItemArt(scene);
  const [ox, oy] = itemOrigin(k);
  const img = scene.add.image(0, 0, `snowman.${k}`).setOrigin(ox, oy).setTint(tint);
  if (k === 'coal') img.setAngle(Phaser.Math.Between(0, 359));
  return img;
}

/** Display transform for an item on a figure with item scale s. */
export function itemPose(k: Kind, sp: Spot, s: number): { x: number; y: number; sx: number; sy: number; angle: number } {
  const sc = s / RES;
  if (k === 'mitten') {
    const dir = sp.f ? -1 : 1;
    const rad = (sp.a * Math.PI) / 180;
    return {
      x: sp.x + Math.cos(rad) * 6 * s * dir, y: sp.y + Math.sin(rad) * 6 * s,
      sx: sp.f ? -sc : sc, sy: sc, angle: sp.f ? -(sp.a + 90) : sp.a + 90,
    };
  }
  if (k === 'coal') {
    // buttons a touch bigger than the face coals
    const big = sp.h === 2 ? 0.82 : 1.25;
    return { x: sp.x, y: sp.y, sx: sc * big, sy: sc * big, angle: sp.a };
  }
  return { x: sp.x, y: sp.y, sx: sp.f ? -sc : sc, sy: sc, angle: sp.f ? -sp.a : sp.a };
}

export interface Figure {
  cont: Phaser.GameObjects.Container;
  back: Phaser.GameObjects.Container;
  balls: Phaser.GameObjects.Container;
  front: Phaser.GameObjects.Container;
  shadow: Phaser.GameObjects.Image;
  views: BallView[];
  g: Geom;
  /** Put an item image (already created) onto the figure at spot sp (immediately). */
  attach(img: Phaser.GameObjects.Image, k: Kind, sp: Spot): void;
}

export function buildFigure(scene: Phaser.Scene, r: readonly number[], off: readonly number[], rot: readonly number[],
  x: number, y: number, tint: number): Figure {
  const g = geom(r, off);
  ensureBallArt(scene);
  const cont = scene.add.container(x, y);
  const shadow = scene.add.image(0, 2, 'snowman.shadow').setScale((g.rb * 2.3) / 124, (g.rb * 2.3) / 124).setTint(tint);
  const back = scene.add.container(0, 0);
  const balls = scene.add.container(0, 0);
  const front = scene.add.container(0, 0);
  const centers = [g.cB, g.cM, g.cS];
  const views = centers.map((c, i) => {
    const v = makeBall(scene, r[i], rot[i] ?? 0, tint);
    v.cont.setPosition(c.x, c.y);
    balls.add(v.cont);
    return v;
  });
  cont.add([shadow, back, balls, front]);
  const attach = (img: Phaser.GameObjects.Image, k: Kind, sp: Spot) => {
    const layer = BACK.includes(k) ? back : front;
    const p = itemPose(k, sp, g.s);
    img.setPosition(p.x, p.y).setScale(p.sx, p.sy).setAngle(p.angle);
    (img as unknown as { zr: number }).zr = RANK[k] + (k === 'coal' && sp.h === 2 ? 1 : 0);
    layer.add(img);
    layer.sort('zr');
  };
  return { cont, back, balls, front, shadow, views, g, attach };
}
