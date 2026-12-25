import Phaser from 'phaser';

/**
 * A ghost finger that draws the gesture instead of telling it: it presses at the first point, glides through the others, lifts and repeats.
 * World coordinates. Returns a function that fades it away.
 */
export function ghost(s: Phaser.Scene, pts: [number, number][], ms = 1400, depth = 1950): () => void {
  const ring = s.add.image(pts[0][0], pts[0][1], 'glow').setDisplaySize(150, 150).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0).setDepth(depth), tip = s.add.image(pts[0][0], pts[0][1], 'dot').setDisplaySize(60, 60).setAlpha(0).setDepth(depth + 1);
  const trail = s.add.graphics().setDepth(depth - 1).setBlendMode(Phaser.BlendModes.ADD), all = [ring, tip]; let alive = true, n = 0;
  const glide = (i: number): void => {
    if (!alive) return; if (i >= pts.length) { s.tweens.add({ targets: [...all, trail], alpha: 0, delay: 250, duration: 300, onComplete: () => { if (alive) s.time.delayedCall(700, loop); } }); return; }
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
    s.tweens.addCounter({ from: 0, to: 1, duration: ms / (pts.length - 1), ease: 'Sine.easeInOut', onUpdate: (tw) => { if (!alive) return; const k = tw.getValue() ?? 0, x = ax + (bx - ax) * k, y = ay + (by - ay) * k; for (const o of all) o.setPosition(x, y); if (++n % 2) trail.fillStyle(0xdcefff, 0.5).fillCircle(x, y, 7); }, onComplete: () => glide(i + 1) });
  };
  const loop = (): void => {
    if (!alive) return; trail.clear().setAlpha(1); for (const o of all) o.setPosition(pts[0][0], pts[0][1]);
    s.tweens.add({ targets: all, alpha: 0.85, duration: 260, onComplete: () => glide(1) });
  };
  loop();
  return () => { if (!alive) return; alive = false; s.tweens.add({ targets: [...all, trail], alpha: 0, duration: 200, onComplete: () => { ring.destroy(); tip.destroy(); trail.destroy(); } }); };
}
