/**
 * Shared procedural textures, generated once in Boot. Keys:
 *   'px'       1×1 white
 *   'dot'      soft round particle (32px)
 *   'bokeh'    big soft out-of-focus snowflake (64px)
 *   'spark'    4-point twinkle (32px)
 *   'glow'     radial warm glow (128px), use with ADD blend
 *   'star'     5-point star (64px), for star rewards
 */
export function makeSharedTextures(scene: Phaser.Scene): void {
  const tex = scene.textures;
  if (tex.exists('px')) return;

  const canvasTex = (key: string, size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) => {
    const ct = tex.createCanvas(key, size, size);
    if (!ct) return;
    draw(ct.getContext(), size);
    ct.refresh();
  };

  canvasTex('px', 1, (c) => { c.fillStyle = '#fff'; c.fillRect(0, 0, 1, 1); });

  const radial = (key: string, size: number, stops: [number, string][]) =>
    canvasTex(key, size, (c, s) => {
      const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      stops.forEach(([o, col]) => g.addColorStop(o, col));
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    });

  radial('dot', 32, [[0, 'rgba(255,255,255,1)'], [0.5, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
  radial('bokeh', 64, [[0, 'rgba(255,255,255,0.55)'], [0.65, 'rgba(255,255,255,0.4)'], [0.85, 'rgba(255,255,255,0.15)'], [1, 'rgba(255,255,255,0)']]);
  radial('glow', 128, [[0, 'rgba(255,255,255,0.9)'], [0.3, 'rgba(255,255,255,0.4)'], [1, 'rgba(255,255,255,0)']]);

  canvasTex('spark', 32, (c, s) => {
    c.fillStyle = '#fff';
    c.beginPath();
    const m = s / 2;
    c.moveTo(m, 0); c.quadraticCurveTo(m, m, s, m); c.quadraticCurveTo(m, m, m, s);
    c.quadraticCurveTo(m, m, 0, m); c.quadraticCurveTo(m, m, m, 0);
    c.fill();
  });

  canvasTex('star', 64, (c, s) => {
    c.fillStyle = '#fff';
    c.beginPath();
    const cx = s / 2, cy = s / 2 + 2, R = s * 0.47, r = R * 0.48;
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rad = i % 2 ? r : R;
      c.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
    }
    c.closePath();
    c.lineJoin = 'round';
    c.lineWidth = 4;
    c.strokeStyle = '#fff';
    c.fill();
    c.stroke();
  });
}
