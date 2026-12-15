import Phaser from 'phaser';
/**
 * Gesture helpers for tactile chores. All return a `dispose()` function and clean up on scene shutdown.
 * Coordinates are game units (720×1280).
 *
 *   swipe(scene, zone, cb)   strokes inside a rect; cb gets each move segment (for scraping, grating, peeling)
 *   stir(scene, cx, cy, r, cb) circular motion around a point; cb gets accumulated turns (for mixing, opening cans)
 *   hold(scene, zone, cb)    press-and-hold; cb(heldSeconds, isDown) every frame (pouring, squeezing)
 *   drawPath(scene, zone, cb) freehand path; cb(points) on release (tinsel, wishes, sparklers)
 *   makeDraggable(scene, obj, opts) drag with lift/settle + drop-target check
 */

export interface Rect { x: number; y: number; w: number; h: number }

const inRect = (r: Rect, x: number, y: number) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function autoDispose(scene: Phaser.Scene, off: () => void): () => void {
  let done = false;
  const d = () => { if (!done) { done = true; off(); } };
  scene.events.once('shutdown', d);
  return d;
}

export interface SwipeSegment { x0: number; y0: number; x1: number; y1: number; dx: number; dy: number; len: number }

export function swipe(scene: Phaser.Scene, zone: Rect, cb: (seg: SwipeSegment) => void, onEnd?: () => void): () => void {
  let last: { x: number; y: number } | null = null;
  const down = (p: Phaser.Input.Pointer) => { if (inRect(zone, p.x, p.y)) last = { x: p.x, y: p.y }; };
  const move = (p: Phaser.Input.Pointer) => {
    if (!last || !p.isDown) return;
    if (!inRect(zone, p.x, p.y)) { last = { x: p.x, y: p.y }; return; }
    const dx = p.x - last.x, dy = p.y - last.y, len = Math.hypot(dx, dy);
    if (len < 2) return;
    cb({ x0: last.x, y0: last.y, x1: p.x, y1: p.y, dx, dy, len });
    last = { x: p.x, y: p.y };
  };
  const up = () => { if (last) onEnd?.(); last = null; };
  scene.input.on('pointerdown', down);
  scene.input.on('pointermove', move);
  scene.input.on('pointerup', up);
  return autoDispose(scene, () => {
    scene.input.off('pointerdown', down); scene.input.off('pointermove', move); scene.input.off('pointerup', up);
  });
}

/** Calls cb(totalTurns, deltaTurns, direction) as the finger circles around (cx, cy). Ignores touches outside rMax. */
export function stir(scene: Phaser.Scene, cx: number, cy: number, rMax: number,
  cb: (turns: number, delta: number) => void): () => void {
  let lastA: number | null = null;
  let total = 0;
  const ang = (p: Phaser.Input.Pointer) => Math.atan2(p.y - cy, p.x - cx);
  const down = (p: Phaser.Input.Pointer) => { if (Math.hypot(p.x - cx, p.y - cy) <= rMax) lastA = ang(p); };
  const move = (p: Phaser.Input.Pointer) => {
    if (lastA === null || !p.isDown) return;
    const r = Math.hypot(p.x - cx, p.y - cy);
    if (r < 12 || r > rMax * 1.4) return;
    const a = ang(p);
    let d = a - lastA;
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    lastA = a;
    const turns = Math.abs(d) / (Math.PI * 2);
    total += turns;
    cb(total, turns);
  };
  const up = () => { lastA = null; };
  scene.input.on('pointerdown', down);
  scene.input.on('pointermove', move);
  scene.input.on('pointerup', up);
  return autoDispose(scene, () => {
    scene.input.off('pointerdown', down); scene.input.off('pointermove', move); scene.input.off('pointerup', up);
  });
}

/** Press and hold inside zone. cb runs every frame with total held seconds while down (and once with isDown=false on release). */
export function hold(scene: Phaser.Scene, zone: Rect, cb: (heldSeconds: number, isDown: boolean) => void): () => void {
  let down = false;
  let held = 0;
  const onDown = (p: Phaser.Input.Pointer) => { if (inRect(zone, p.x, p.y)) down = true; };
  const onUp = () => { if (down) { down = false; cb(held, false); } };
  const tick = (_t: number, dt: number) => { if (down) { held += dt / 1000; cb(held, true); } };
  scene.input.on('pointerdown', onDown);
  scene.input.on('pointerup', onUp);
  scene.events.on('update', tick);
  return autoDispose(scene, () => {
    scene.input.off('pointerdown', onDown); scene.input.off('pointerup', onUp); scene.events.off('update', tick);
  });
}

export interface Pt { x: number; y: number }

/** Freehand path inside zone. onMove gets the growing path; onDone gets the final path (≥ 2 points). */
export function drawPath(scene: Phaser.Scene, zone: Rect, onDone: (pts: Pt[]) => void,
  onMove?: (pts: Pt[]) => void, minStep = 6): () => void {
  let pts: Pt[] | null = null;
  const down = (p: Phaser.Input.Pointer) => { if (inRect(zone, p.x, p.y)) pts = [{ x: p.x, y: p.y }]; };
  const move = (p: Phaser.Input.Pointer) => {
    if (!pts || !p.isDown) return;
    const l = pts[pts.length - 1];
    if (Math.hypot(p.x - l.x, p.y - l.y) < minStep) return;
    pts.push({ x: Phaser.Math.Clamp(p.x, zone.x, zone.x + zone.w), y: Phaser.Math.Clamp(p.y, zone.y, zone.y + zone.h) });
    onMove?.(pts);
  };
  const up = () => { if (pts && pts.length >= 2) onDone(pts); pts = null; };
  scene.input.on('pointerdown', down);
  scene.input.on('pointermove', move);
  scene.input.on('pointerup', up);
  return autoDispose(scene, () => {
    scene.input.off('pointerdown', down); scene.input.off('pointermove', move); scene.input.off('pointerup', up);
  });
}

export interface DragOpts {
  /** Return true if dropping at (x, y) is accepted. Rejected drops float back home. */
  onDrop?: (x: number, y: number) => boolean;
  onPick?: () => void;
  onMove?: (x: number, y: number) => void;
  /** Lift the object above the finger so it is visible (game units). */
  liftY?: number;
  /** Return home when rejected (default true). */
  returnHome?: boolean;
}

/** Make an interactive game object draggable with a cozy lift / settle feel. */
export function makeDraggable(scene: Phaser.Scene,
  obj: Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform & Phaser.GameObjects.Components.Depth,
  opts: DragOpts = {}): void {
  const home = { x: obj.x, y: obj.y };
  const lift = opts.liftY ?? 40;
  const baseDepth = obj.depth;
  const sx = obj.scaleX, sy = obj.scaleY;
  if (!obj.input) (obj as unknown as Phaser.GameObjects.Image).setInteractive({ useHandCursor: true });
  scene.input.setDraggable(obj);
  obj.on('dragstart', () => {
    obj.setDepth(900);
    scene.tweens.add({ targets: obj, scaleX: sx * 1.08, scaleY: sy * 1.08, duration: 120 });
    opts.onPick?.();
  });
  obj.on('drag', (_p: Phaser.Input.Pointer, x: number, y: number) => {
    obj.x = x;
    obj.y = y - lift;
    opts.onMove?.(obj.x, obj.y);
  });
  obj.on('dragend', () => {
    scene.tweens.add({ targets: obj, scaleX: sx, scaleY: sy, duration: 160 });
    const ok = opts.onDrop ? opts.onDrop(obj.x, obj.y) : true;
    if (!ok && opts.returnHome !== false) {
      scene.tweens.add({ targets: obj, x: home.x, y: home.y, duration: 380, ease: 'Back.easeOut', onComplete: () => obj.setDepth(baseDepth) });
    } else if (ok) {
      obj.setDepth(baseDepth);
    }
  });
}
