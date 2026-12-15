import type { DayPhase } from '../../core/clock';
import { EXTERIOR_TINT } from '../../scenes/hub/paint';

/**
 * Hub decoration for a finished snowball fight: three soft splats on the front-fence pickets and a couple of
 * fallen snow clumps at its foot. 140×50 game units (SVG is authored at 2× and drawn at scale 0.5).
 * The hub does not tint decorations, so we bake one variant per phase, multiplied like the hub's yard props.
 */
const mul = (a: number, b: number) => {
  const c = (s: number) => Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255);
  return `#${((c(16) << 16) | (c(8) << 8) | c(0)).toString(16).padStart(6, '0')}`;
};

function splat(cx: number, cy: number, r: number, fill: string, shade: string): string {
  const lobes = [[0, 1, 0.42], [0.9, 0.92, 0.34], [1.8, 1.05, 0.44], [2.6, 0.9, 0.32], [3.4, 1, 0.4], [4.3, 0.88, 0.34], [5.2, 1, 0.38]];
  const shape = (dy: number, col: string) =>
    `<g fill="${col}"><ellipse cx="${cx}" cy="${cy + dy}" rx="${r}" ry="${r * 0.85}"/>` +
    lobes.map(([a, d, rr]) => `<circle cx="${(cx + Math.cos(a) * r * d).toFixed(1)}" cy="${(cy + dy + Math.sin(a) * r * d * 0.85).toFixed(1)}" r="${(r * rr).toFixed(1)}"/>`).join('') +
    `<circle cx="${cx + r * 0.2}" cy="${cy + dy + r * 1.5}" r="${r * 0.2}"/></g>`;
  return shape(3, shade) + shape(0, fill);
}

export function hubSvg(p: DayPhase): string {
  const t = EXTERIOR_TINT[p];
  const snow = mul(0xf4f7fb, t), shade = mul(0xcfdced, t), hi = mul(0xffffff, t);
  const body =
    splat(46, 34, 15, snow, shade) +
    splat(148, 24, 12, snow, shade) +
    splat(232, 40, 13, snow, shade) +
    `<g fill="${shade}"><ellipse cx="100" cy="92" rx="18" ry="6"/><ellipse cx="196" cy="94" rx="14" ry="5"/></g>` +
    `<g fill="${snow}"><circle cx="98" cy="86" r="10"/><circle cx="110" cy="89" r="6"/><circle cx="196" cy="89" r="8"/></g>` +
    `<g fill="${hi}"><ellipse cx="40" cy="28" rx="6" ry="3"/><ellipse cx="144" cy="19" rx="5" ry="2.5"/><ellipse cx="227" cy="34" rx="5" ry="2.5"/></g>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="280" height="100" viewBox="0 0 280 100">${body}</svg>`;
  return 'data:image/svg+xml;base64,' + btoa(svg);
}
