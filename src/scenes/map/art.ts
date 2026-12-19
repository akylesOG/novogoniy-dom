/**
 * Village map art. Two full-screen bakes (ground, objects) + an optional warm "lit windows" bake + small sprites.
 * All baked ONCE at 1× (cached by key incl. H). Anchors (windows, chimneys, lamps, bulbs) are computed by running the
 * same draw code against a no-op context, so they exist even when the textures are cached.
 */
import { GROUND_FINISH, PROP_FINISH, PAL, TAU, birch, canvasTex, circ, css, drift, ell, fir, line, poly, rr, rngFrom, type Ctx } from './canvas';
import { densify, type MapLayout, type Pt } from './layout';

export interface WinAnchor { pts: number[] }
export interface Anchors {
  windows: WinAnchor[];
  chimneys: Pt[];
  lamps: Pt[];
  bulbs: (Pt & { c: number })[];
  bell: Pt;
  carousel: { x: number; y: number; s: number };
}

const NULL_CTX = new Proxy({}, { get: () => () => undefined, set: () => true }) as unknown as Ctx;
const BULBS = [0xf2c14e, 0xe8505b, 0x56b6e0, 0x79c56d];

const ROAD = 0xc7cedb, ROAD_D = 0xb1bccd, ROAD_EDGE = 0xdbe3ee;
const ICE = 0x9fcde4, ICE_L = 0xc4e4f2;
const OBJ_TOP_PAD = 190;

export const groundKey = (L: MapLayout) => `map.ground.${L.h}`;
export const objectsKey = (L: MapLayout) => `map.objects.${L.h}`;
export const litKey = (L: MapLayout) => `map.lit.${L.h}`;
export const objTop = (L: MapLayout) => L.top - OBJ_TOP_PAD;

// ═════════════════════════════ ground ═════════════════════════════

export function bakeGround(scene: Phaser.Scene, L: MapLayout): void {
  const y0 = L.top - 30;
  canvasTex(scene, groundKey(L), 720, L.h - y0, (c) => {
    const r = rngFrom('map-ground');
    // snow field with a soft wavy far edge
    c.fillStyle = css(PAL.snow);
    c.beginPath();
    c.moveTo(0, L.top);
    for (let x = 0; x <= 720; x += 30) c.lineTo(x, L.top - 4 - 6 * Math.sin(x * 0.02 + 0.7));
    c.lineTo(720, L.h); c.lineTo(0, L.h); c.closePath(); c.fill();
    // gentle rolling drifts (blue shadows)
    for (let i = 0; i < 26; i++) {
      const y = L.top + 20 + r() * (L.ph - 20);
      const s = L.s(y);
      ell(c, r() * 760 - 20, y, (60 + r() * 120) * s, (8 + r() * 8) * s, PAL.snowSh, 0.35 + r() * 0.25);
    }
    // fair square: trampled snow
    ell(c, L.fair.x, L.fair.y - 10 * L.k, 170 * L.k, 70 * L.k, 0xd6dde8);
    ell(c, L.fair.x, L.fair.y - 14 * L.k, 160 * L.k, 62 * L.k, 0xe2e8f0);
    // pond
    pond(c, L);
    // road + lanes
    const road = densify(L.road, 10);
    roadStroke(c, L, road, 1);
    for (const lane of L.lanes) roadStroke(c, L, densify(lane, 8), 0.55);
    // footprints from the fair to a house, and around the pond
    const steps = densify([L.at(0.7, 0.66), L.at(0.68, 0.72), L.at(0.66, 0.76)], 6);
    steps.forEach((p, i) => ell(c, p.x + (i % 2 ? 4 : -4), p.y, 3 * L.s(p.y), 1.6 * L.s(p.y), PAL.snowSh2, 0.8));
   }, 0, y0, GROUND_FINISH);
}

function roadStroke(c: Ctx, L: MapLayout, p: Pt[], wk: number): void {
  const width = (y: number) => (26 + 18 * ((y - L.top) / L.ph)) * L.k * wk;
  const pass = (extra: number, color: number, a = 1, off = 0) => {
    c.strokeStyle = css(color, a);
    c.lineCap = 'round';
    for (let i = 1; i < p.length; i++) {
      const a0 = p[i - 1], b = p[i];
      c.lineWidth = Math.max(1, width(b.y) + extra);
      c.beginPath();
      c.moveTo(a0.x, a0.y + off); c.lineTo(b.x, b.y + off);
      c.stroke();
    }
  };
  pass(10, PAL.snowSh2, 0.6, 3);
  pass(6, ROAD_EDGE);
  pass(0, ROAD);
  // runner tracks
  for (const side of [-1, 1]) {
    c.strokeStyle = css(ROAD_D, 0.9);
    c.lineWidth = 2 * L.k * wk;
    c.beginPath();
    p.forEach((q, i) => {
      const n = p[Math.min(p.length - 1, i + 1)], m = p[Math.max(0, i - 1)];
      const dx = n.x - m.x, dy = n.y - m.y, len = Math.hypot(dx, dy) || 1;
      const o = side * width(q.y) * 0.2;
      const x = q.x - (dy / len) * o, y = q.y + (dx / len) * o;
      if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
    });
    c.stroke();
  }
}

function pond(c: Ctx, L: MapLayout): void {
  const { x, y, rx, ry } = L.pond;
  ell(c, x + 4, y + 8, rx + 22, ry + 14, PAL.snowSh2, 0.8);
  ell(c, x, y + 2, rx + 16, ry + 10, PAL.snowSh);
  ell(c, x, y, rx, ry, ICE);
  ell(c, x - rx * 0.08, y - ry * 0.12, rx * 0.86, ry * 0.74, ICE_L);
  ell(c, x - rx * 0.02, y - ry * 0.02, rx * 0.66, ry * 0.52, 0xd3ebf5);
  // skate scribbles + glints
  c.strokeStyle = css(0xffffff, 0.55);
  c.lineWidth = 1.5;
  for (const [a, b, k] of [[0.2, 2.4, 0.5], [3.4, 5.6, 0.36], [1.2, 3.0, 0.28], [4.2, 6.0, 0.6]]) {
    c.beginPath(); c.ellipse(x + rx * 0.05, y, rx * k, ry * k * 0.9, 0, a, b); c.stroke();
  }
  poly(c, [x - rx * 0.5, y - ry * 0.3, x - rx * 0.2, y - ry * 0.45, x - rx * 0.16, y - ry * 0.38, x - rx * 0.46, y - ry * 0.22], 0xffffff, 0.6);
  // snow pushed to the bank
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * TAU;
    const px = x + Math.cos(a) * (rx + 6), py = y + Math.sin(a) * (ry + 4);
    circ(c, px, py, (6 + (i % 3) * 2) * L.k, PAL.snow);
  }
}

// ═════════════════════════════ objects ═════════════════════════════

type Item = { y: number; draw: (c: Ctx, a: Anchors) => void };

/** Returns anchors; bakes the objects texture if missing. */
export function bakeObjects(scene: Phaser.Scene, L: MapLayout): Anchors {
  const items = objectItems(L);
  const run = (c: Ctx): Anchors => {
    const a: Anchors = { windows: [], chimneys: [], lamps: [], bulbs: [], bell: { x: 0, y: 0 }, carousel: { x: 0, y: 0, s: 1 } };
    items.sort((p, q) => p.y - q.y).forEach((it) => it.draw(c, a));
    return a;
  };
  let anchors: Anchors | null = null;
  canvasTex(scene, objectsKey(L), 720, L.h - objTop(L), (c) => { anchors = run(c); }, 0, objTop(L), PROP_FINISH);
  return anchors ?? run(NULL_CTX);
}

/** Warm window panes only (shown with alpha at dusk/night). */
export function bakeLit(scene: Phaser.Scene, L: MapLayout, a: Anchors): void {
  canvasTex(scene, litKey(L), 720, L.h - objTop(L), (c) => {
    for (const w of a.windows) poly(c, w.pts, 0xffd27a);
  }, 0, objTop(L));
}

function objectItems(L: MapLayout): Item[] {
  const items: Item[] = [];
  const add = (y: number, draw: Item['draw']) => items.push({ y, draw });
  const r = rngFrom('map-objects');

  // ── far forest band along the horizon (dense on the left = the Forest place), gap where the road enters
  const gapX = L.road[L.road.length - 1].x;
  for (let row = 0; row < 3; row++) {
    for (let x = -20; x < 760; x += 22 + r() * 16) {
      const leftK = Math.max(0, 1 - x / 420);
      if (row === 2 && r() > leftK * 0.9) continue;
      if (row === 1 && x > 520 && r() < 0.5) continue;
      if (Math.abs(x - gapX) < 26 + row * 6) continue;
      const y = L.top + 4 + row * 16 * L.k + r() * 6;
      const sc = L.s(y) * (0.42 + r() * 0.22 + leftK * 0.22 + row * 0.06);
      const dark = row === 0;
      if (r() < 0.12 && row > 0) add(y, (c) => birch(c, x, y, sc * 0.8));
      else add(y, (c) => fir(c, x, y, sc, dark));
    }
  }
  // forest place: a few big firs, a log pile and a hay feeder
  const F = L.spots.forest;
  [[-90, 0.02, 1.05], [-40, 0.045, 1.25], [60, 0.03, 1.1], [100, 0.06, 0.9], [-120, 0.07, 0.85]].forEach(([dx, fy, k]) => {
    const y = L.top + fy * L.ph;
    add(y, (c) => fir(c, F.x + dx, y, L.s(y) * k));
  });
  { const y = L.top + 0.1 * L.ph; add(y, (c) => logPile(c, F.x + 10, y, L.s(y))); }
  { const y = L.top + 0.085 * L.ph; add(y, (c) => hayFeeder(c, F.x + 74, y, L.s(y))); }

  // ── church on the hill
  add(L.church.y, (c, a) => church(c, L.church.x, L.church.y, L.s(L.church.y), a));
  for (const [dx, dy] of [[-92, -6], [78, 4], [96, -10]]) {
    const y = L.church.y + dy;
    add(y, (c) => birch(c, L.church.x + dx, y, L.s(y) * 0.75));
  }

  // ── village houses
  L.houses.forEach((h, i) => add(h.y, (c, a) => house(c, h.x, h.y, L.s(h.y) * h.s, !!h.flip, h.roof ?? i % 3, a, false)));
  // a well and a couple of snowmen
  { const p = L.at(0.2, 0.67); add(p.y, (c) => well(c, p.x, p.y, L.s(p.y))); }
  { const p = L.at(0.86, 0.45); add(p.y, (c) => snowman(c, p.x, p.y, L.s(p.y) * 0.8)); }
  { const p = L.at(0.83, 0.33); add(p.y, (c) => haystack(c, p.x, p.y, L.s(p.y))); }
  { const p = L.at(0.12, 0.43); add(p.y, (c) => wattle(c, p.x - 50 * L.s(p.y), p.x + 40 * L.s(p.y), p.y, L.s(p.y))); }
  { const p = L.at(0.9, 0.4); add(p.y, (c) => wattle(c, p.x - 60 * L.s(p.y), p.x + 50 * L.s(p.y), p.y, L.s(p.y))); }
  // scattered firs / birches in the village
  for (const [fx, fy, k, b] of [[0.04, 0.3, 0.8, 0], [0.97, 0.18, 0.75, 1], [0.36, 0.6, 0.7, 0], [0.98, 0.62, 0.9, 0], [0.8, 0.86, 0.8, 1], [0.03, 0.8, 0.9, 0], [0.7, 0.28, 0.8, 0], [0.75, 0.3, 0.65, 0], [0.62, 0.36, 0.7, 1]]) {
    const p = L.at(fx, fy);
    add(p.y, (c) => (b ? birch(c, p.x, p.y, L.s(p.y) * k) : fir(c, p.x, p.y, L.s(p.y) * k)));
  }

  // ── pond extras: bench, string-light poles, a little drift
  const P = L.pond;
  { const y = P.y + P.ry + 6; add(y, (c) => bench(c, P.x + P.rx * 0.62, y, L.s(y))); }
  { const y = P.y - P.ry - 4; add(y, (c) => drift(c, P.x - P.rx * 0.5, y, 60 * L.k, 16 * L.k)); }
  const poleA = { x: P.x - P.rx - 4, y: P.y - 6 }, poleB = { x: P.x + P.rx * 0.4, y: P.y - P.ry - 10 };
  add(poleA.y, (c, a) => lightPole(c, poleA.x, poleA.y, L.s(poleA.y), poleB, L.s(poleB.y), a));
  add(poleB.y, (c) => lightPole(c, poleB.x, poleB.y, L.s(poleB.y)));

  // ── fair: big tree, stalls, carousel base, flag garland
  const fr = L.fair, k = L.s(fr.y);
  { const y = fr.y - 64 * k; add(y, (c, a) => fairTree(c, fr.x - 96 * k, y, L.s(y) * 1.25, a)); }
  { const y = fr.y - 52 * k; add(y, (c) => stall(c, fr.x + 92 * k, y, L.s(y), 0x3f8f62, 'bagels')); }
  { const y = fr.y + 18 * k; add(y, (c) => stall(c, fr.x - 118 * k, y, L.s(y), PAL.red, 'samovar')); }
  { const y = fr.y + 26 * k; add(y, (c) => stall(c, fr.x + 112 * k, y, L.s(y), 0x3f6fb0, 'mandarins')); }
  add(fr.y, (c, a) => carouselBase(c, fr.x, fr.y, k, a));
  add(fr.y - 70 * k, (c) => flagGarland(c, fr.x - 96 * k, fr.y - 64 * k - 100 * k, fr.x + 92 * k, fr.y - 52 * k - 70 * k, k));

  // ── home: our izba with lights, its tree, a snowman and a sled
  const Hm = L.spots.home, hk = L.s(Hm.y);
  add(Hm.y, (c, a) => house(c, Hm.x, Hm.y, hk * 1.4, false, 3, a, true));
  { const y = Hm.y + 4; add(y, (c, a) => homeTree(c, Hm.x - 96 * hk, y, hk * 0.9, a)); }
  { const y = Hm.y + 30 * hk; add(y, (c) => snowman(c, Hm.x + 120 * hk, y, hk * 0.75)); }
  { const y = Hm.y + 22 * hk; add(y, (c) => picketFence(c, Hm.x - 130 * hk, Hm.x + 40 * hk, y, hk)); }

  // ── street lamps along the road
  for (const p of L.lamps) {
    const lx = p.x + 30 * L.s(p.y);
    add(p.y, (c, a) => lamp(c, lx, p.y, L.s(p.y), a));
  }
  return items;
}

// ───────────────────────────── buildings ─────────────────────────────

const TRIM = [0x3f6fb0, 0x3f8f62, 0xc8464f, 0x3f6fb0];
const WALLS = [0x9b6442, 0x8a5a3c, 0xa86f48, 0x8a5a3c];

/**
 * Izba in 3/4 view: gable end facing us + the long side going back. Origin = front-left-bottom centre of the gable.
 * flip = long side to the left.
 */
function house(c: Ctx, x: number, y: number, s: number, flip: boolean, v: number, a: Anchors, home: boolean): void {
  const f = flip ? -1 : 1;
  const X = (dx: number) => x + dx * s * f;
  const Y = (dy: number) => y + dy * s;
  const P = (...p: number[]) => p.map((v2, i) => (i % 2 ? Y(v2) : X(v2)));
  const wall = WALLS[v % 4], side = shade(wall, 0.22), trim = TRIM[v % 4];
  // shadow
  ell(c, X(40), Y(2), 74 * s, 12 * s, PAL.snowSh, 0.9);
  // long side wall (goes back-right, rising 16)
  poly(c, P(30, 0, 92, -16, 92, -62, 30, -46), side);
  for (let i = 1; i < 6; i++) line(c, P(30, -i * 8, 92, -16 - i * 8), shade(side, 0.2), 1.2 * s);
  // side windows
  for (const wx of [44, 70]) win(c, P(wx, -16 - (wx - 30) * 0.26, wx + 13, -16 - (wx + 13 - 30) * 0.26, wx + 13, -34 - (wx + 13 - 30) * 0.26, wx, -34 - (wx - 30) * 0.26), trim, a, s, true);
  // front gable wall
  rr(c, X(-30) - (flip ? 60 * s : 0), Y(-46), 60 * s, 46 * s, 2 * s, wall);
  for (let i = 1; i < 6; i++) line(c, P(-30, -i * 8, 30, -i * 8), shade(wall, 0.18), 1.2 * s);
  // log ends at the corners
  for (let i = 0; i < 6; i++) { circ(c, X(-30), Y(-4 - i * 8), 3.6 * s, 0xd9a36c); circ(c, X(30), Y(-4 - i * 8), 3.6 * s, 0xd9a36c); }
  // gable triangle + carved trim
  poly(c, P(-34, -45, 0, -80, 34, -45), shade(wall, -0.05));
  for (let i = 1; i < 4; i++) line(c, P(-34 + i * 8, -45 - i * 8, 34 - i * 8, -45 - i * 8), shade(wall, 0.15), 1 * s);
  // attic window (round)
  circ(c, X(0), Y(-58), 6.5 * s, PAL.cream);
  circ(c, X(0), Y(-58), 4.6 * s, PAL.glass);
  a.windows.push({ pts: circlePts(X(0), Y(-58), 4.6 * s) });
  // front window(s)
  if (home) {
    win(c, P(-22, -12, -6, -12, -6, -32, -22, -32), trim, a, s);
    win(c, P(6, -12, 22, -12, 22, -32, 6, -32), trim, a, s);
  } else {
    win(c, P(-8, -12, 8, -12, 8, -32, -8, -32), trim, a, s);
  }
  // roof slope over the long side (snow), lumpy eave
  poly(c, P(0, -82, 60, -98, 98, -62, 38, -46), PAL.snow);
  poly(c, P(38, -46, 98, -62, 98, -57, 38, -41), PAL.snowSh);
  for (let i = 0; i <= 6; i++) { const t = i / 6; circ(c, X(38 + 60 * t), Y(-44 - 16 * t), 3.8 * s, PAL.snow); }
  line(c, P(0, -82, 60, -98), 0xffffff, 2.2 * s);
  // gable edge boards (причелины) + snow on the near slope edge
  line(c, P(-36, -44, 0, -82, 36, -44), trim, 3 * s);
  line(c, P(-38, -47, 0, -86), PAL.snow, 4.5 * s);
  circ(c, X(0), Y(-84), 4 * s, PAL.snow);
  // chimney
  rr(c, X(66) - (flip ? 9 * s : 0), Y(-108), 9 * s, 18 * s, 2 * s, 0xb4553f);
  rr(c, X(64) - (flip ? 13 * s : 0), Y(-112), 13 * s, 5 * s, 2 * s, PAL.snow);
  a.chimneys.push({ x: X(70.5), y: Y(-114) });
  // snow at the foot
  for (let i = 0; i < 7; i++) circ(c, X(-30 + i * 10), Y(1), (4 + (i % 2) * 1.5) * s, PAL.snow);
  if (home) {
    // door wreath, garland on the gable, a warm porch lamp
    const n = 9;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const bx = X(-34 + 34 * t), by = Y(-45 - 35 * t) + 3 * s;
      const bx2 = X(34 - 34 * t), by2 = Y(-45 - 35 * t) + 3 * s;
      a.bulbs.push({ x: bx, y: by, c: BULBS[i % 4] }, { x: bx2, y: by2, c: BULBS[(i + 2) % 4] });
    }
    for (let i = 0; i <= 8; i++) { const t = i / 8; a.bulbs.push({ x: X(38 + 60 * t), y: Y(-40 - 16 * t), c: BULBS[(i + 1) % 4] }); }
  }
}

function win(c: Ctx, pts: number[], trim: number, a: Anchors, s: number, sideWall = false): void {
  // carved frame (наличник): cream outline + coloured top
  const [x0, y0, x1, y1, x2, y2, x3, y3] = pts;
  const grow = (k: number) => {
    const cx = (x0 + x2) / 2, cy = (y0 + y2) / 2;
    return pts.map((v, i) => (i % 2 ? cy + (v - cy) * (1 + k * 1.1) : cx + (v - cx) * (1 + k)));
  };
  poly(c, grow(0.45), PAL.cream);
  poly(c, pts, PAL.glass);
  // cross bar
  line(c, [(x0 + x1) / 2, (y0 + y1) / 2, (x3 + x2) / 2, (y3 + y2) / 2], PAL.cream, 1.4 * s);
  // little peaked top
  const tx = (x2 + x3) / 2, ty = (y2 + y3) / 2;
  poly(c, [x3 - (x2 - x3) * 0.25, y3 - 1.5 * s, tx, ty - 7 * s, x2 + (x2 - x3) * 0.25, y2 - 1.5 * s], trim);
  line(c, [x3 - (x2 - x3) * 0.2, y3 - 3 * s, tx, ty - 8.5 * s, x2 + (x2 - x3) * 0.2, y2 - 3 * s], PAL.snow, 1.6 * s);
  // sill snow
  line(c, [x0 - 1, y0 + 1.5 * s, x1 + 1, y1 + 1.5 * s], PAL.snow, 2.4 * s);
  a.windows.push({ pts });
  void sideWall;
}

function church(c: Ctx, x: number, y: number, s: number, a: Anchors): void {
  const W1 = 0xf2eee8, W2 = 0xd9d3cc;
  ell(c, x + 10 * s, y + 2, 84 * s, 13 * s, PAL.snowSh, 0.9);
  // nave (side going back-right) + front
  poly(c, [x + 26 * s, y, x + 70 * s, y - 12 * s, x + 70 * s, y - 52 * s, x + 26 * s, y - 40 * s], W2);
  rr(c, x - 26 * s, y - 42 * s, 52 * s, 42 * s, 2 * s, W1);
  // roof of the nave
  poly(c, [x - 30 * s, y - 40 * s, x + 26 * s, y - 40 * s, x + 74 * s, y - 52 * s, x + 18 * s, y - 52 * s], PAL.snow);
  poly(c, [x - 30 * s, y - 42 * s, x + 26 * s, y - 42 * s, x + 26 * s, y - 38 * s, x - 30 * s, y - 38 * s], 0x5b8f6f);
  // arched windows
  for (const wx of [-14, 6]) {
    archWin(c, x + wx * s, y - 12 * s, 8 * s, 18 * s, a);
  }
  archWin(c, x + 44 * s, y - 20 * s, 7 * s, 16 * s, a);
  // central drum + blue onion dome with gold stars
  rr(c, x + 2 * s, y - 76 * s, 28 * s, 28 * s, 3 * s, W1);
  archWin(c, x + 12 * s, y - 54 * s, 6 * s, 12 * s, a);
  onion(c, x + 16 * s, y - 76 * s, 20 * s, 0x3f6fb0, true);
  // bell tower on the left with a green tent roof
  rr(c, x - 50 * s, y - 70 * s, 24 * s, 70 * s, 2 * s, W1);
  rr(c, x - 31 * s, y - 70 * s, 5 * s, 70 * s, 1, W2);
  rr(c, x - 44 * s, y - 62 * s, 12 * s, 16 * s, 6 * s, 0x3c4458);
  circ(c, x - 38 * s, y - 52 * s, 4 * s, PAL.gold);
  a.bell = { x: x - 38 * s, y: y - 52 * s };
  poly(c, [x - 54 * s, y - 70 * s, x - 38 * s, y - 112 * s, x - 22 * s, y - 70 * s], 0x4f8f5f);
  poly(c, [x - 38 * s, y - 112 * s, x - 22 * s, y - 70 * s, x - 34 * s, y - 70 * s], 0x3f7a52);
  line(c, [x - 54 * s, y - 72 * s, x - 38 * s, y - 112 * s], PAL.snow, 3 * s);
  onion(c, x - 38 * s, y - 112 * s, 7 * s, PAL.gold, false);
  // snow at the foot + a little fence
  for (let i = 0; i < 12; i++) circ(c, x - 52 * s + i * 11 * s, y + 1, 4.5 * s, PAL.snow);
}

function onion(c: Ctx, x: number, y: number, r: number, color: number, stars: boolean): void {
  c.fillStyle = css(color);
  c.beginPath();
  c.moveTo(x - r * 0.75, y);
  c.bezierCurveTo(x - r * 1.35, y - r * 0.9, x - r * 0.3, y - r * 1.4, x, y - r * 2.1);
  c.bezierCurveTo(x + r * 0.3, y - r * 1.4, x + r * 1.35, y - r * 0.9, x + r * 0.75, y);
  c.closePath();
  c.fill();
  // highlight
  c.fillStyle = css(0xffffff, 0.25);
  c.beginPath();
  c.ellipse(x - r * 0.4, y - r * 0.8, r * 0.18, r * 0.45, -0.3, 0, TAU);
  c.fill();
  if (stars) for (const [dx, dy] of [[-0.4, -0.5], [0.3, -0.7], [0.1, -1.2], [-0.1, -0.3], [0.5, -0.25]]) circ(c, x + dx * r, y + dy * r, r * 0.08, PAL.gold);
  // snow cap
  ell(c, x - r * 0.25, y - r * 1.55, r * 0.3, r * 0.14, PAL.snow, 1, -0.5);
  line(c, [x, y - r * 2.1, x, y - r * 2.5], PAL.gold, Math.max(1.2, r * 0.1));
  circ(c, x, y - r * 2.55, Math.max(1.5, r * 0.12), PAL.gold);
}

function archWin(c: Ctx, x: number, y: number, w: number, h: number, a: Anchors): void {
  rr(c, x - w / 2 - 1.5, y - h - 1.5, w + 3, h + 3, w / 2 + 1.5, PAL.cream);
  rr(c, x - w / 2, y - h, w, h, w / 2, 0x6f8fb8);
  const pts: number[] = [];
  for (let i = 0; i <= 8; i++) { const t = Math.PI + (i / 8) * Math.PI; pts.push(x + Math.cos(t) * w / 2, y - h + w / 2 + Math.sin(t) * w / 2); }
  pts.push(x + w / 2, y, x - w / 2, y);
  a.windows.push({ pts });
}

function circlePts(x: number, y: number, r: number): number[] {
  const p: number[] = [];
  for (let i = 0; i < 12; i++) { const t = (i / 12) * TAU; p.push(x + Math.cos(t) * r, y + Math.sin(t) * r); }
  return p;
}

const shade = (c: number, k: number) => {
  const to = k >= 0 ? 0x1d2333 : 0xffffff, t = Math.abs(k);
  const ar = (c >> 16) & 255, ag = (c >> 8) & 255, ab = c & 255;
  const br = (to >> 16) & 255, bg = (to >> 8) & 255, bb = to & 255;
  return (Math.round(ar + (br - ar) * t) << 16) | (Math.round(ag + (bg - ag) * t) << 8) | Math.round(ab + (bb - ab) * t);
};

// ───────────────────────────── props ─────────────────────────────

function well(c: Ctx, x: number, y: number, s: number): void {
  ell(c, x + 4 * s, y + 2, 26 * s, 6 * s, PAL.snowSh);
  rr(c, x - 16 * s, y - 20 * s, 32 * s, 20 * s, 3 * s, PAL.wood);
  for (let i = 1; i < 3; i++) line(c, [x - 16 * s, y - i * 7 * s, x + 16 * s, y - i * 7 * s], PAL.woodD, 1.2 * s);
  ell(c, x, y - 20 * s, 16 * s, 4 * s, PAL.snow);
  line(c, [x - 13 * s, y - 20 * s, x - 13 * s, y - 46 * s], PAL.woodD, 3 * s);
  line(c, [x + 13 * s, y - 20 * s, x + 13 * s, y - 46 * s], PAL.woodD, 3 * s);
  poly(c, [x - 20 * s, y - 44 * s, x, y - 58 * s, x + 20 * s, y - 44 * s], PAL.wood);
  poly(c, [x - 21 * s, y - 45 * s, x, y - 60 * s, x + 4 * s, y - 57 * s, x - 16 * s, y - 43 * s], PAL.snow);
  rr(c, x - 3 * s, y - 34 * s, 6 * s, 8 * s, 1, 0x8a96a8); // bucket
}

export function snowman(c: Ctx, x: number, y: number, s: number): void {
  ell(c, x + 4 * s, y + 2, 22 * s, 5 * s, PAL.snowSh);
  circ(c, x, y - 14 * s, 16 * s, PAL.snowSh);
  circ(c, x - 1, y - 15 * s, 15 * s, PAL.snow);
  circ(c, x, y - 38 * s, 11 * s, PAL.snowSh);
  circ(c, x - 1, y - 39 * s, 10 * s, PAL.snow);
  circ(c, x, y - 55 * s, 8 * s, PAL.snowSh);
  circ(c, x - 0.5, y - 56 * s, 7.5 * s, PAL.snow);
  poly(c, [x + 2 * s, y - 56 * s, x + 12 * s, y - 54 * s, x + 2 * s, y - 52 * s], 0xf28c28);
  rr(c, x - 8 * s, y - 70 * s, 16 * s, 8 * s, 2 * s, PAL.red); // bucket hat (red pail)
  line(c, [x - 8 * s, y - 46 * s, x + 8 * s, y - 46 * s], PAL.red, 3 * s); // scarf
  circ(c, x - 3 * s, y - 58 * s, 1.2 * s, PAL.ink);
  circ(c, x + 3 * s, y - 58 * s, 1.2 * s, PAL.ink);
}

function logPile(c: Ctx, x: number, y: number, s: number): void {
  ell(c, x, y + 1, 30 * s, 6 * s, PAL.snowSh);
  for (let row = 0; row < 3; row++) for (let i = 0; i < 4 - row; i++) {
    const lx = x - 18 * s + i * 12 * s + row * 6 * s, ly = y - 5 * s - row * 10 * s;
    circ(c, lx, ly, 5.5 * s, PAL.woodD); circ(c, lx - 0.5, ly - 0.5, 4.6 * s, 0xd9a36c);
  }
  ell(c, x, y - 30 * s, 18 * s, 4 * s, PAL.snow);
}

function hayFeeder(c: Ctx, x: number, y: number, s: number): void {
  ell(c, x, y + 1, 26 * s, 6 * s, PAL.snowSh);
  line(c, [x - 16 * s, y, x - 16 * s, y - 34 * s], PAL.woodD, 3 * s);
  line(c, [x + 16 * s, y, x + 16 * s, y - 34 * s], PAL.woodD, 3 * s);
  ell(c, x, y - 18 * s, 15 * s, 10 * s, 0xd8b35a);
  poly(c, [x - 22 * s, y - 32 * s, x, y - 46 * s, x + 22 * s, y - 32 * s], PAL.wood);
  poly(c, [x - 23 * s, y - 33 * s, x, y - 48 * s, x + 6 * s, y - 44 * s, x - 18 * s, y - 31 * s], PAL.snow);
  // a hare nibbling
  ell(c, x + 26 * s, y - 5 * s, 7 * s, 5 * s, 0xe6e2da);
  circ(c, x + 32 * s, y - 9 * s, 3.5 * s, 0xe6e2da);
  ell(c, x + 31 * s, y - 16 * s, 1.4 * s, 5 * s, 0xe6e2da, 1, -0.2);
  ell(c, x + 34 * s, y - 16 * s, 1.4 * s, 5 * s, 0xd8d2c8, 1, 0.2);
}

function bench(c: Ctx, x: number, y: number, s: number): void {
  ell(c, x, y + 2, 26 * s, 5 * s, PAL.snowSh);
  line(c, [x - 18 * s, y, x - 18 * s, y - 10 * s], PAL.woodD, 2.4 * s);
  line(c, [x + 18 * s, y, x + 18 * s, y - 10 * s], PAL.woodD, 2.4 * s);
  rr(c, x - 24 * s, y - 13 * s, 48 * s, 5 * s, 2 * s, PAL.wood);
  rr(c, x - 24 * s, y - 24 * s, 48 * s, 5 * s, 2 * s, PAL.wood);
  line(c, [x - 24 * s, y - 25 * s, x + 24 * s, y - 25 * s], PAL.snow, 2.5 * s);
  line(c, [x - 24 * s, y - 14 * s, x + 24 * s, y - 14 * s], PAL.snow, 2 * s);
}

function lightPole(c: Ctx, x: number, y: number, s: number, to?: Pt, s2?: number, a?: Anchors): void {
  line(c, [x, y, x, y - 54 * s], 0x5e4a3c, 3 * s);
  circ(c, x, y - 55 * s, 2.5 * s, PAL.snow);
  if (to && a && s2) {
    const x2 = to.x, y2 = to.y - 54 * s2;
    const n = 12;
    c.strokeStyle = css(0x3c4458, 0.9);
    c.lineWidth = 1;
    c.beginPath();
    for (let i = 0; i <= n; i++) {
      const t = i / n, bx = x + (x2 - x) * t, by = y - 54 * s + (y2 - (y - 54 * s)) * t + Math.sin(t * Math.PI) * 16 * s;
      if (i === 0) c.moveTo(bx, by); else c.lineTo(bx, by);
      if (i > 0 && i < n) a.bulbs.push({ x: bx, y: by + 2, c: BULBS[i % 4] });
    }
    c.stroke();
  }
}

function lamp(c: Ctx, x: number, y: number, s: number, a: Anchors): void {
  ell(c, x, y + 1, 9 * s, 3 * s, PAL.snowSh);
  line(c, [x, y, x, y - 54 * s], 0x3c4458, 3 * s);
  rr(c, x - 6 * s, y - 66 * s, 12 * s, 13 * s, 3 * s, 0x3c4458);
  rr(c, x - 4 * s, y - 64 * s, 8 * s, 9 * s, 2 * s, 0xf6e2b4);
  poly(c, [x - 8 * s, y - 66 * s, x, y - 73 * s, x + 8 * s, y - 66 * s], 0x3c4458);
  ell(c, x, y - 72 * s, 6 * s, 2.4 * s, PAL.snow);
  a.lamps.push({ x, y: y - 60 * s });
}

function stall(c: Ctx, x: number, y: number, s: number, awning: number, goods: 'bagels' | 'samovar' | 'mandarins'): void {
  ell(c, x + 4 * s, y + 2, 40 * s, 7 * s, PAL.snowSh);
  // posts + counter
  line(c, [x - 30 * s, y, x - 30 * s, y - 50 * s], PAL.woodD, 3 * s);
  line(c, [x + 30 * s, y, x + 30 * s, y - 50 * s], PAL.woodD, 3 * s);
  rr(c, x - 32 * s, y - 22 * s, 64 * s, 22 * s, 3 * s, PAL.wood);
  rr(c, x - 32 * s, y - 22 * s, 64 * s, 5 * s, 2 * s, PAL.woodL);
  for (let i = 1; i < 4; i++) line(c, [x - 32 * s + i * 16 * s, y - 16 * s, x - 32 * s + i * 16 * s, y - 1], shade(PAL.wood, 0.2), 1 * s);
  // goods on the counter
  if (goods === 'samovar') {
    ell(c, x - 6 * s, y - 30 * s, 9 * s, 9 * s, 0xe0a83a);
    rr(c, x - 10 * s, y - 45 * s, 8 * s, 8 * s, 2 * s, 0xe0a83a);
    ell(c, x - 9 * s, y - 32 * s, 3 * s, 5 * s, 0xffe08a, 0.8);
    rr(c, x + 6 * s, y - 28 * s, 6 * s, 6 * s, 1.5 * s, PAL.cream);
    rr(c, x + 14 * s, y - 28 * s, 6 * s, 6 * s, 1.5 * s, PAL.cream);
  } else if (goods === 'bagels') {
    for (let i = 0; i < 4; i++) { circ(c, x - 18 * s + i * 12 * s, y - 27 * s, 4.5 * s, 0xc98a4a); circ(c, x - 18 * s + i * 12 * s, y - 27 * s, 1.8 * s, PAL.wood); }
    line(c, [x - 22 * s, y - 44 * s, x + 22 * s, y - 44 * s], 0xe9d9b8, 1 * s);
    for (let i = 0; i < 5; i++) { circ(c, x - 18 * s + i * 9 * s, y - 39 * s, 3.6 * s, 0xd99c58); circ(c, x - 18 * s + i * 9 * s, y - 39 * s, 1.4 * s, awning); }
  } else {
    for (let i = 0; i < 6; i++) circ(c, x - 14 * s + (i % 3) * 9 * s + (i > 2 ? 4.5 * s : 0), y - 26 * s - (i > 2 ? 6 * s : 0), 4.2 * s, 0xf28c28);
    circ(c, x + 16 * s, y - 27 * s, 4.2 * s, 0xf28c28);
    ell(c, x - 8 * s, y - 33 * s, 3 * s, 1.5 * s, 0x4f8f5f);
  }
  // striped awning with scallops + snow
  const top = y - 58 * s, bot = y - 46 * s;
  for (let i = 0; i < 8; i++) {
    const x0 = x - 36 * s + i * 9 * s;
    poly(c, [x0, bot, x0 + 2 * s, top, x0 + 11 * s, top, x0 + 9 * s, bot], i % 2 ? PAL.cream : awning);
    c.fillStyle = css(i % 2 ? PAL.cream : awning);
    c.beginPath(); c.arc(x0 + 4.5 * s, bot, 4.5 * s, 0, Math.PI); c.fill();
  }
  rr(c, x - 36 * s, top - 6 * s, 74 * s, 8 * s, 4 * s, PAL.snow);
}

function carouselBase(c: Ctx, x: number, y: number, s: number, a: Anchors): void {
  ell(c, x + 4 * s, y + 4 * s, 66 * s, 16 * s, PAL.snowSh);
  ell(c, x, y, 60 * s, 16 * s, 0xb83a44);
  ell(c, x, y - 4 * s, 60 * s, 15 * s, PAL.red);
  ell(c, x, y - 5 * s, 54 * s, 12 * s, 0xf0d9a8);
  for (let i = 0; i < 16; i++) { const t = (i / 16) * TAU; circ(c, x + Math.cos(t) * 57 * s, y - 2 * s + Math.sin(t) * 13 * s, 1.6 * s, PAL.gold); }
  rr(c, x - 4 * s, y - 82 * s, 8 * s, 78 * s, 3 * s, PAL.gold);
  a.carousel = { x, y, s };
}

/** Carousel roof (separate sprite, drawn above the riding horses). Origin: centre at the roof's bottom rim. */
export function bakeCarouselRoof(scene: Phaser.Scene): string {
  const key = 'map.carouselRoof';
  canvasTex(scene, key, 150, 120, (c) => {
    const x = 75, y = 92, s = 1;
    // cone with stripes
    for (let i = 0; i < 10; i++) {
      const a0 = -64 + i * 12.8, a1 = a0 + 12.8;
      poly(c, [x, y - 70 * s, x + a0 * s, y, x + a1 * s, y], i % 2 ? PAL.cream : PAL.red);
    }
    poly(c, [x, y - 70, x + 64, y, x + 30, y], 0x1d2333, 0.08);
    // scalloped valance
    for (let i = 0; i < 10; i++) {
      const bx = x - 64 + i * 12.8 + 6.4;
      c.fillStyle = css(i % 2 ? PAL.red : PAL.gold);
      c.beginPath(); c.arc(bx, y, 6.4, 0, Math.PI); c.fill();
    }
    rr(c, x - 66, y - 3, 132, 6, 3, PAL.gold);
    // snow on top + finial + pennant
    poly(c, [x - 16, y - 54, x, y - 72, x + 12, y - 58, x + 2, y - 60], PAL.snow);
    line(c, [x, y - 70, x, y - 88], PAL.gold, 2.2);
    poly(c, [x, y - 88, x + 18, y - 84, x, y - 80], PAL.red);
    circ(c, x, y - 71, 3, PAL.gold);
  });
  return key;
}

function fairTree(c: Ctx, x: number, y: number, s: number, a: Anchors): void {
  fir(c, x, y, s);
  const pts: [number, number][] = [[-20, -20], [14, -24], [-8, -44], [12, -50], [-4, -70], [-22, -30], [22, -18], [4, -36]];
  pts.forEach(([dx, dy], i) => { circ(c, x + dx * s, y + dy * s - 6 * s, 3 * s, [PAL.red, PAL.gold, 0x56b6e0][i % 3]); });
  // star on top
  c.fillStyle = css(PAL.gold);
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const t = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? 3.5 * s : 8 * s;
    c.lineTo(x + Math.cos(t) * rad, y - 102 * s + Math.sin(t) * rad);
  }
  c.closePath(); c.fill();
  for (let i = 0; i < 10; i++) {
    const t = i / 10;
    a.bulbs.push({ x: x + (-26 + 52 * ((i * 7) % 10) / 10) * s * (1 - t * 0.6), y: y - (16 + t * 70) * s, c: BULBS[i % 4] });
  }
}

function homeTree(c: Ctx, x: number, y: number, s: number, a: Anchors): void {
  fir(c, x, y, s);
  for (let i = 0; i < 7; i++) {
    const t = i / 7;
    a.bulbs.push({ x: x + ((i % 2 ? 1 : -1) * (24 - t * 18)) * s, y: y - (18 + t * 64) * s, c: BULBS[i % 4] });
  }
  circ(c, x, y - 99 * s, 4 * s, PAL.gold);
}

function flagGarland(c: Ctx, x0: number, y0: number, x1: number, y1: number, s: number): void {
  const n = 12;
  line(c, [x0, y0, (x0 + x1) / 2, Math.max(y0, y1) + 24 * s, x1, y1], 0x3c4458, 1);
  c.strokeStyle = css(0x3c4458, 0.9); c.lineWidth = 1;
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2, Math.max(y0, y1) + 40 * s, x1, y1); c.stroke();
  for (let i = 1; i < n; i++) {
    const t = i / n;
    const bx = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
    const by = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * (Math.max(y0, y1) + 40 * s) + t * t * y1;
    poly(c, [bx - 4 * s, by, bx + 4 * s, by, bx, by + 9 * s], [PAL.red, PAL.gold, 0x3f6fb0, 0x4f8f5f][i % 4]);
  }
}

function haystack(c: Ctx, x: number, y: number, s: number): void {
  ell(c, x + 4 * s, y + 2, 30 * s, 6 * s, PAL.snowSh);
  c.fillStyle = css(0xd8b35a);
  c.beginPath(); c.moveTo(x - 24 * s, y); c.quadraticCurveTo(x - 22 * s, y - 44 * s, x, y - 48 * s); c.quadraticCurveTo(x + 22 * s, y - 44 * s, x + 24 * s, y); c.closePath(); c.fill();
  c.fillStyle = css(0xc49a45);
  c.beginPath(); c.moveTo(x + 4 * s, y); c.quadraticCurveTo(x + 18 * s, y - 30 * s, x + 2 * s, y - 46 * s); c.quadraticCurveTo(x + 22 * s, y - 40 * s, x + 24 * s, y); c.closePath(); c.fill();
  c.fillStyle = css(PAL.snow);
  c.beginPath(); c.moveTo(x - 18 * s, y - 30 * s); c.quadraticCurveTo(x - 14 * s, y - 50 * s, x + 4 * s, y - 50 * s); c.quadraticCurveTo(x + 18 * s, y - 44 * s, x + 16 * s, y - 32 * s); c.quadraticCurveTo(x, y - 36 * s, x - 18 * s, y - 30 * s); c.fill();
  line(c, [x, y - 48 * s, x + 2 * s, y - 60 * s], PAL.woodD, 2 * s);
}

/** Woven wattle fence (плетень) with snow on top. */
function wattle(c: Ctx, x0: number, x1: number, y: number, s: number): void {
  for (let x = x0; x <= x1; x += 14 * s) line(c, [x, y + 2, x, y - 22 * s], PAL.woodD, 2.2 * s);
  for (let i = 0; i < 3; i++) {
    const yy = y - 6 * s - i * 6 * s;
    c.strokeStyle = css(i % 2 ? PAL.wood : 0x7d5236); c.lineWidth = 3 * s;
    c.beginPath(); c.moveTo(x0, yy);
    for (let x = x0; x < x1; x += 7 * s) c.quadraticCurveTo(x + 3.5 * s, yy + ((x / (7 * s)) % 2 ? 2 : -2) * s, x + 7 * s, yy);
    c.stroke();
  }
  line(c, [x0, y - 21 * s, x1, y - 21 * s], PAL.snow, 4 * s);
  for (let x = x0; x <= x1; x += 14 * s) circ(c, x, y - 23 * s, 2.5 * s, PAL.snow);
}

function picketFence(c: Ctx, x0: number, x1: number, y: number, s: number): void {
  line(c, [x0, y - 10 * s, x1, y - 10 * s], PAL.woodD, 2.4 * s);
  for (let x = x0; x <= x1; x += 9 * s) {
    poly(c, [x, y, x, y - 16 * s, x + 3 * s, y - 19 * s, x + 6 * s, y - 16 * s, x + 6 * s, y], 0xa8744e);
    circ(c, x + 3 * s, y - 19 * s, 3 * s, PAL.snow);
  }
}

// ───────────────────────────── sprites ─────────────────────────────

/** Horse-drawn sleigh, side view facing RIGHT. ~120×64, origin bottom-centre. */
export function bakeSleigh(scene: Phaser.Scene): string {
  const key = 'map.sleigh';
  canvasTex(scene, key, 124, 70, (c) => {
    const by = 62;
    ell(c, 62, by + 2, 56, 5, 0x1d2333, 0.15);
    // horse
    const H1 = 0x7a4a2e, H2 = 0x5e3822;
    for (const lx of [74, 82, 98, 106]) line(c, [lx, by - 20, lx + (lx % 2 ? 2 : -2), by - 2], lx < 90 ? H2 : H1, 4);
    ell(c, 90, by - 26, 20, 10, H1);
    poly(c, [102, by - 32, 112, by - 50, 120, by - 46, 112, by - 28], H1);
    ell(c, 117, by - 46, 6, 4, H1, 1, 0.4);
    line(c, [104, by - 34, 110, by - 50], 0x3a2416, 3.5);
    line(c, [72, by - 28, 66, by - 18], 0x3a2416, 3);
    circ(c, 116, by - 48, 1.2, PAL.ink);
    // дуга (painted shaft bow) with bells
    c.strokeStyle = css(PAL.red); c.lineWidth = 4; c.lineCap = 'round';
    c.beginPath(); c.arc(102, by - 30, 12, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
    circ(c, 102, by - 42, 2.6, PAL.gold);
    circ(c, 96, by - 30, 2, PAL.gold); circ(c, 108, by - 30, 2, PAL.gold);
    // shafts
    line(c, [56, by - 18, 98, by - 26], PAL.woodD, 2.4);
    // sleigh body
    c.fillStyle = css(0xc8404a);
    c.beginPath();
    c.moveTo(14, by - 36); c.lineTo(58, by - 26); c.quadraticCurveTo(64, by - 12, 54, by - 10); c.lineTo(18, by - 10);
    c.quadraticCurveTo(8, by - 20, 14, by - 36); c.fill();
    poly(c, [16, by - 30, 54, by - 24, 54, by - 20, 16, by - 24], PAL.gold);
    // runners
    c.strokeStyle = css(0x3c4458); c.lineWidth = 2.6;
    c.beginPath(); c.moveTo(12, by - 2); c.lineTo(58, by - 2); c.quadraticCurveTo(68, by - 2, 66, by - 12); c.stroke();
    line(c, [22, by - 10, 22, by - 2], 0x3c4458, 2); line(c, [48, by - 10, 48, by - 2], 0x3c4458, 2);
    // a rider in a sheepskin coat and fur hat
    rr(c, 26, by - 50, 18, 20, 6, 0x8a5a3c);
    circ(c, 36, by - 54, 6, 0xf1c9a5);
    rr(c, 29, by - 64, 14, 8, 4, 0x5e3b27);
    line(c, [42, by - 42, 70, by - 30], 0x3a2416, 1.4); // reins
    // snow on the sleigh rim
    line(c, [16, by - 37, 30, by - 34], PAL.snow, 2.4);
  });
  return key;
}

/** Tiny skaters for the pond (3 colour variants). 22×34, origin bottom-centre. */
export function bakeSkaters(scene: Phaser.Scene): string[] {
  const coats = [0xd8434e, 0x3f6fb0, 0x4f8f5f];
  return coats.map((coat, i) => {
    const key = `map.skater${i}`;
    canvasTex(scene, key, 24, 36, (c) => {
      line(c, [10, 26, 8, 33], 0x3c4458, 2.4);
      line(c, [14, 26, 17, 33], 0x3c4458, 2.4);
      line(c, [4, 34, 12, 34], 0xc0c8d4, 1.4);
      line(c, [13, 34, 21, 34], 0xc0c8d4, 1.4);
      rr(c, 6, 12, 12, 16, 5, coat);
      line(c, [6, 15, 1, 21], coat, 3);
      line(c, [18, 15, 23, 20], coat, 3);
      circ(c, 12, 9, 5, 0xf1c9a5);
      rr(c, 7, 2, 10, 6, 3, [0xf2c14e, 0xd8434e, 0xf4f7fb][i]);
      circ(c, 12, 2, 2.2, PAL.snow);
      line(c, [8, 14, 16, 14], [0xf4f7fb, 0xf2c14e, 0xd8434e][i], 2.4);
    });
    return key;
  });
}

/** Carousel horse (small, facing right). 26×22, origin centre. */
export function bakeCarouselHorse(scene: Phaser.Scene): string {
  const key = 'map.cHorse';
  canvasTex(scene, key, 28, 24, (c) => {
    ell(c, 13, 13, 8, 5, 0xf4f0e8);
    poly(c, [18, 12, 22, 4, 26, 6, 22, 13], 0xf4f0e8);
    line(c, [8, 16, 6, 22], 0xe3dccf, 2); line(c, [17, 16, 19, 22], 0xe3dccf, 2);
    line(c, [5, 12, 2, 16], 0xd8b35a, 2);
    rr(c, 10, 8, 7, 4, 2, PAL.red);
    line(c, [19, 6, 21, 3], 0xd8b35a, 2);
  });
  return key;
}

/** Wooden signpost for the hub yard (post + arrow board). Origin: post foot centre at (60, 118). 170×124. */
export function drawSignpost(c: Ctx, ox: number, oy: number): void {
  const x = ox, y = oy;
  ell(c, x + 6, y + 1, 34, 7, PAL.snowSh);
  rr(c, x - 5, y - 96, 10, 98, 4, PAL.woodD);
  rr(c, x - 3, y - 96, 4, 98, 2, PAL.wood);
  // arrow board pointing right
  const bx = x - 64, by = y - 92, bw = 150, bh = 38;
  poly(c, [bx, by + 4, bx + bw - 16, by, bx + bw, by + bh / 2, bx + bw - 16, by + bh, bx, by + bh - 2], PAL.woodD);
  poly(c, [bx + 3, by + 6, bx + bw - 17, by + 3, bx + bw - 4, by + bh / 2, bx + bw - 17, by + bh - 3, bx + 3, by + bh - 4], 0xae7442);
  line(c, [bx + 6, by + 12, bx + bw - 24, by + 10], 0xc08a60, 1.4, 0.8);
  circ(c, bx + 9, by + bh / 2, 2.2, 0x4a2e1e);
  // snow on top of board + post cap
  c.fillStyle = css(PAL.snow);
  c.beginPath();
  c.moveTo(bx - 2, by + 6);
  c.quadraticCurveTo(bx + 30, by - 8, bx + 70, by + 1);
  c.quadraticCurveTo(bx + 110, by - 7, bx + bw - 14, by + 2);
  c.lineTo(bx + bw - 14, by + 5);
  c.lineTo(bx - 2, by + 8);
  c.fill();
  circ(c, x, y - 97, 7, PAL.snow);
  // drift at the foot
  drift(c, x - 4, y - 1, 44, 12);
}
