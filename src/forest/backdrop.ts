import Phaser from 'phaser';
import type { DayPhase } from '../core/clock';
import { lowEnd } from '../core/device';
import { ensureLookTextures, LOOK_TEX } from '../core/look';
import { H, W } from '../core/style';
import { blob, canvas, clamp, gouache, lerp, mix, noise1, rgba, rng, soften, taper, warmLight, wash, type Ctx, type Rng } from './paint';
import { forestPalette, type ForestPalette } from './palette';
import { bury } from './props';
import { bough, paintTree, trunk, type Species, type TreeStamp } from './trees';

/** Depth bands. Your own content: 0…999. */
export const FD = { sky: -1000, far: -900, mid: -800, near: -700, world: -500, glow: -400, front: 1500 } as const;

export interface ForestLight { x: number; y: number; r: number; color?: number; /** baked strength, default palette warmth */ power?: number; /** live flickering glow (default true) */ glow?: boolean }

export interface ForestOpts {
  /** texture prefix; use your chore id */
  id: string;
  /** another seed = another place in the woods */
  seed?: number;
  /** freeze a time of day (default: the clock) */
  time?: DayPhase;
  /** world width; > 720 when the camera scrolls sideways (parallax is automatic) */
  width?: number;
  /** y where the snow meets the nearest trees (default H·0.64) */
  ground?: number;
  /** 0 = open field … 1 = forest … 1.6 = thicket */
  density?: number;
  /** near-tree species weights */
  species?: Partial<Record<Species, number>>;
  /** where no near tree may stand */
  clearings?: { x: number; w: number }[];
  /** trodden path: centre y for a world x */
  path?: (x: number) => number;
  /** moon / sun as fractions of the screen */
  orb?: { x: number; y: number };
  lights?: ForestLight[];
  /** your own static art, painted into the world layer (world coordinates) and lit by `lights` like everything else */
  paint?: (c: Ctx, P: ForestPalette, r: Rng) => void;
  /** 0 = none, 1 = default */
  fog?: number; beams?: number; snowfall?: number;
  /** wide worlds: world x where a dark near trunk sweeps across mid-screen as the camera passes */
  trunks?: number[];
  /** dark out-of-focus boughs framing the top corners (default true) */
  frame?: boolean;
}

export interface NearTree { x: number; base: number; h: number; w: number; species: Species }
export interface Forest { P: ForestPalette; width: number; ground: number; trees: NearTree[]; orb: { x: number; y: number } }

const SKY_K = 0.5;

/** Builds the whole layered forest behind your scene. Bakes once; every texture is freed when the scene shuts down. */
export function addForest(scene: Phaser.Scene, o: ForestOpts): Forest {
  const P = forestPalette(o.time), seed = o.seed ?? 1, width = o.width ?? W, G = Math.round(o.ground ?? H * 0.64), dens = o.density ?? 1;
  const orb = { x: (o.orb?.x ?? 0.66) * W, y: (o.orb?.y ?? 0.16) * H };
  const r = rng(seed * 104729 + 17), pre = `forest.${o.id}.`, span = width - W;
  ensureLookTextures(scene);
  const made: string[] = [];
  const upload = (name: string, src: HTMLCanvasElement): string => {
    const key = pre + name;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    scene.textures.addCanvas(key, src); made.push(key); return key;
  };
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => made.forEach((k) => scene.textures.remove(k)));

  // ── a small bank of painted trees, reused by every layer
  const bank: Record<Species, TreeStamp[]> = {
    spruce: [1, 2, 3, 4].map((i) => paintTree('spruce', P, { seed: seed * 10 + i, spread: [0.14, 0.18, 0.21, 0.24][i - 1] })),
    pine: [1, 2].map((i) => paintTree('pine', P, { seed: seed * 10 + i })),
    birch: [1, 2].map((i) => paintTree('birch', P, { seed: seed * 10 + i })),
    dead: [],
  };
  if (o.species?.dead) bank.dead.push(paintTree('dead', P, { seed, h: 700 }));
  const small = new Map<TreeStamp, HTMLCanvasElement>();
  const plant = (c: Ctx, s: TreeStamp, x: number, base: number, h: number, flip: boolean) => {
    const k = h / s.h; let img = s.img, q = 1;
    if (k < 0.55) { q = 0.5; img = small.get(s) ?? soften(s.img, 0.5); small.set(s, img); }
    c.save(); c.translate(x, base); c.scale(flip ? -k / q : k / q, k / q); c.drawImage(img, -s.cx * q, -s.base * q); c.restore();
  };
  const pick = (weights: Partial<Record<Species, number>>): TreeStamp => {
    const e = (Object.entries(weights) as [Species, number][]).filter(([s, w]) => w > 0 && bank[s].length); let t = r() * e.reduce((a, [, w]) => a + w, 0);
    for (const [s, w] of e) { t -= w; if (t <= 0) return bank[s][Math.floor(r() * bank[s].length)]; }
    return bank.spruce[0];
  };

  // ── sky
  {
    const r = rng(seed * 31 + 7); // own stream: the same woods at every hour
    const w = W * SKY_K, h = Math.round((G + 40) * SKY_K), [cv, c] = canvas(w, h);
    const g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, rgba(P.sky[0])); g.addColorStop(0.36, rgba(P.sky[1])); g.addColorStop(0.7, rgba(P.sky[2])); g.addColorStop(1, rgba(P.sky[3]));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    const ox = orb.x * SKY_K, oy = orb.y * SKY_K, R = P.orbR * SKY_K, nz = noise1(seed + 5);
    // cloud veils lit from behind
    for (let i = 0; i < 26; i++) {
      const y = h * (0.12 + r() * 0.75), x = r() * w, l = w * (0.16 + r() * 0.34), near = clamp(1 - Math.hypot(x - ox, y - oy) / (w * 0.8));
      c.fillStyle = rgba(mix(mix(P.sky[2], P.sky[1], r()), P.halo, near * 0.75), 0.1 + near * 0.08);
      for (let k = -4; k <= 4; k++) blob(c, x + k * l * 0.2, y + nz(x + k) * 6, l * 0.24, h * 0.012 * (5 - Math.abs(k)) * 0.6);
    }
    gouache(c, 0, 0, w, h, { n: 2600, size: 17, angle: -0.12, spread: 0.5, jitter: 0.045, alpha: 0.34, seed });
    c.globalCompositeOperation = 'lighter';
    for (const [rr, a] of [[R * 9, 0.42], [R * 4.2, 0.4], [R * 2, 0.5]] as const) {
      const q = c.createRadialGradient(ox, oy, 0, ox, oy, rr); q.addColorStop(0, rgba(P.halo, a * P.haloA)); q.addColorStop(0.4, rgba(P.halo, a * 0.3 * P.haloA)); q.addColorStop(1, rgba(P.halo, 0));
      c.fillStyle = q; c.fillRect(0, 0, w, h);
    }
    c.globalCompositeOperation = 'source-over';
    scene.add.image(0, 0, upload('sky', cv)).setOrigin(0).setScale(1 / SKY_K).setScrollFactor(0).setDepth(FD.sky);
    // the disc itself, crisp
    const [mv, m] = canvas(P.orbR * 2 + 8, P.orbR * 2 + 8), q = P.orbR + 4;
    const mg = m.createRadialGradient(q + 12, q - 14, 4, q, q, P.orbR); mg.addColorStop(0, rgba(mix(P.orb, 0xffffff, 0.5))); mg.addColorStop(0.75, rgba(P.orb)); mg.addColorStop(1, rgba(mix(P.orb, P.halo, 0.45)));
    m.fillStyle = mg; blob(m, q, q, P.orbR, P.orbR);
    if (P.stars > 0.3) { m.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 13; i++) { m.fillStyle = rgba(P.halo, 0.12 + r() * 0.14); blob(m, q + (r() - 0.6) * P.orbR * 1.4, q + (r() - 0.45) * P.orbR * 1.4, P.orbR * (0.06 + r() * 0.24), P.orbR * (0.05 + r() * 0.17), r()); } }
    scene.add.image(orb.x, orb.y, upload('orb', mv)).setScrollFactor(0).setDepth(FD.sky + 2);
    if (P.stars > 0) {
      const groups: Phaser.GameObjects.Image[][] = [[], [], []];
      for (let i = 0; i < 70; i++) {
        const x = r() * W, y = Math.pow(r(), 1.4) * G * 0.72; if (Math.hypot(x - orb.x, y - orb.y) < P.orbR * 2.6) continue;
        const big = r() < 0.1;
        groups[i % 3].push(scene.add.image(x, y, big ? 'spark' : 'dot').setScale(big ? 0.4 + r() * 0.35 : 0.05 + r() * 0.08).setAlpha(P.stars * (0.35 + r() * 0.6)).setTint(r() < 0.3 ? 0xffe9c4 : 0xdcecff).setScrollFactor(0).setDepth(FD.sky + 1));
      }
      groups.forEach((gr, i) => scene.tweens.add({ targets: gr, alpha: '*=0.4', duration: 1700 + i * 600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    }
  }

  // ── three hazy ranks of trees, each darker, sharper and faster than the one behind
  const ranks = [
    { n: 'far', f: 0.12, k: 0.5, h: [0.17, 0.27], step: 26, haze: 0.84, dy: -74, depth: FD.far, sp: { spruce: 5, pine: 1.4 } },
    { n: 'mid', f: 0.3, k: 0.6, h: [0.3, 0.44], step: 62, haze: 0.6, dy: -44, depth: FD.mid, sp: { spruce: 4, pine: 2, birch: 1 } },
    { n: 'near', f: 0.58, k: 0.72, h: [0.4, 0.58], step: 150, haze: 0.4, dy: -16, depth: FD.near, sp: { spruce: 4, pine: 1, birch: 1.4 } },
  ];
  for (const k of ranks) {
    const w = W + span * k.f, bh = Math.round(Math.min(G - 10, k.h[1] * H * 1.1)), base = bh + k.dy + 74, th = bh + 90, [cv, c] = canvas(w * k.k, th * k.k), nz = noise1(seed + k.step), hill = noise1(seed * 3 + k.step);
    c.scale(k.k, k.k);
    const edge = (x: number) => base + hill(x / 190) * 16;
    const trees: [number, number, number, TreeStamp][] = [];
    const step = k.step / Math.max(0.3, dens);
    for (let x = -30; x < w + 30; x += step * (0.6 + r() * 0.9)) {
      const thick = 0.72 + 0.28 * nz(x / 160); if (r() > 0.55 + 0.5 * thick) continue;
      const gap = !span && Math.abs(x - orb.x) < 120 ? 0.72 : 1;
      trees.push([x, edge(x) + r() * 16, H * lerp(k.h[0], k.h[1], r() * thick) * gap, pick(k.sp)]);
    }
    trees.sort((a, b) => a[1] - b[1]);
    for (const [x, b, h, s] of trees) plant(c, s, x, b, Math.min(h, b - 4), x - span * k.f * 0.5 > orb.x);
    wash(c, P.haze, k.haze * 0.8, k.haze);
    // distance also glows: light comes from behind
    wash(c, mix(P.haze, P.halo, 0.6), 0, 0.42 * k.haze + 0.1, (base - 250) * k.k, base * k.k);
    const g = c.createLinearGradient(0, base - 12, 0, th); g.addColorStop(0, rgba(mix(mix(P.snow, P.halo, 0.35), P.haze, k.haze * 0.75))); g.addColorStop(1, rgba(mix(P.snowShade, P.haze, k.haze * 0.6)));
    c.fillStyle = g; c.beginPath(); c.moveTo(0, th); for (let x = 0; x <= w + 20; x += 20) c.lineTo(x, edge(x) + 5); c.lineTo(w + 20, th); c.fill();
    scene.add.image(0, G + k.dy - base, upload(k.n, cv)).setOrigin(0).setScale(1 / k.k).setScrollFactor(k.f, 0).setDepth(k.depth);
  }

  // ── the world layer: snow, near trees, your props, light
  const trees: NearTree[] = [];
  {
    const [cv, c] = canvas(width, H), clear = o.clearings ?? [];
    const free = (x: number, m: number) => clear.every((q) => Math.abs(x - q.x) > q.w / 2 + m);
    const sp = o.species ?? { spruce: 3, pine: 1.3, birch: 1.6 }, plan: { s: TreeStamp; t: NearTree }[] = [];
    for (let x = 20 + r() * 60; x < width; x += (215 / Math.max(0.15, dens)) * (0.6 + r() * 0.9)) {
      const s = pick(sp), h = H * (0.52 + r() * 0.3), w = s.species === 'spruce' ? h * 0.17 : 40;
      if (dens <= 0 || !free(x, w)) continue;
      plan.push({ s, t: { x, base: G + 12 + r() * H * 0.035, h, w, species: s.species } });
    }
    plan.sort((a, b) => a.t.base - b.t.base);
    paintSnow(c, P, seed, width, G, plan.map((p) => p.t), o.path);
    for (const { s, t } of plan) {
      plant(c, s, t.x, t.base, t.h, r() < 0.35);
      // snow drifted against the foot
      const fw = t.species === 'spruce' ? t.w * 0.55 : 44;
      bury(c, P, t.x, t.base, fw * 2.1);
      trees.push(t);
    }
    // ground haze between the feet of the trees
    const g = c.createLinearGradient(0, G - 190, 0, G + 70); g.addColorStop(0, rgba(P.haze, 0)); g.addColorStop(0.75, rgba(P.haze, 0.26)); g.addColorStop(1, rgba(P.haze, 0));
    c.save(); c.globalCompositeOperation = 'source-atop'; c.fillStyle = g; c.fillRect(0, G - 190, width, 260); c.restore();
    o.paint?.(c, P, r);
    for (const l of o.lights ?? []) warmLight(c, { ...l, power: l.power ?? P.warmth }, 0.72);
    const n = Math.ceil(width / 1024), cw = Math.ceil(width / n);
    for (let i = 0; i < n; i++) {
      const [t, tc] = canvas(Math.min(cw, width - i * cw), H); tc.drawImage(cv, -i * cw, 0);
      scene.add.image(i * cw, 0, upload(`world${i}`, t)).setOrigin(0).setDepth(FD.world);
    }
    cv.width = cv.height = 1;
  }
  for (const l of o.lights ?? []) if (l.glow !== false) addGlow(scene, l.x, l.y, l.r * 1.1, l.color ?? P.warm, 0.5 * (l.power ?? P.warmth));

  if ((o.beams ?? 1) > 0) addBeams(scene, P, orb, G, o.beams ?? 1);
  if ((o.fog ?? 1) > 0) addFog(scene, P, G, o.fog ?? 1, width);
  if (o.frame !== false) addFrame(scene, P, upload, seed, span, o.trunks ?? []);
  if ((o.snowfall ?? 1) > 0) addForestSnow(scene, o.snowfall ?? 1);
  addSnowSparkle(scene, P, G, width);
  return { P, width, ground: G, trees, orb };
}

// ───────────────────────────── snow ground ─────────────────────────────
function paintSnow(c: Ctx, P: ForestPalette, seed: number, width: number, G: number, trees: NearTree[], path?: (x: number) => number): void {
  const k = 0.2, h = H - G + 30, y0 = G - 30, [lo, l] = canvas(width * k, h * k), r = rng(seed + 77), D = H - G;
  l.scale(k, k); l.translate(0, -y0);
  const g = l.createLinearGradient(0, G - 20, 0, H);
  g.addColorStop(0, rgba(mix(mix(P.snow, P.snowLit, 0.35), P.haze, 0.25))); g.addColorStop(0.2, rgba(P.snow)); g.addColorStop(0.55, rgba(mix(P.snow, P.snowShade, 0.62))); g.addColorStop(1, rgba(mix(P.snowShade, P.snowDeep, 0.75)));
  l.fillStyle = g; l.fillRect(0, y0, width, h + 10);
  // rolling drifts: lit crest, cold hollow behind the next one
  const ridges: ((x: number) => number)[] = [];
  for (let i = 0; i < 7; i++) {
    const t = Math.pow((i + 0.5) / 7, 1.35), n = noise1(seed * 5 + i * 13), a = 8 + 34 * t, sc = 120 + 300 * t, f = (x: number) => G + 20 + D * t + n(x / sc) * a + n(x / sc * 2.7 + 9) * a * 0.25;
    ridges.push(f);
    for (const [col, al, dy, len] of [[P.snowDeep, 0.3, -a * 1.5, a * 1.5], [P.snowLit, 0.62 - t * 0.3, 0, a * 1.9]] as const) {
      for (let x = 0; x < width; x += 10) {
        const y = f(x), q = l.createLinearGradient(0, y + dy, 0, y + dy + len), up = dy < 0;
        const lift = clamp(0.55 + n(x / sc + 40) * 0.6);
        q.addColorStop(0, rgba(col, up ? 0 : al * lift)); q.addColorStop(1, rgba(col, up ? al * (1 - lift * 0.5) : 0));
        l.fillStyle = q; l.fillRect(x, y + dy, 10.6, len);
      }
    }
  }
  // long cold shadows falling towards us
  for (const t of trees) {
    const L = Math.min(D * 0.62, t.h * 0.42), w = t.species === 'spruce' ? t.w * 0.95 : 13, dx = -L * 0.42;
    l.fillStyle = rgba(P.snowDeep, 0.34); taper(l, [t.x, t.base, t.x + dx * 0.5, t.base + L * 0.5, t.x + dx, t.base + L], w * 1.5, t.species === 'spruce' ? 6 : 9);
    if (t.species !== 'spruce') { l.fillStyle = rgba(P.snowDeep, 0.2); blob(l, t.x + dx * 1.2, t.base + L * 1.1, 90, 26, 0.4); }
  }
  if (path) for (let x = -10; x < width + 10; x += 5) {
    const y = path(x), q = l.createLinearGradient(0, y - 44, 0, y + 48);
    q.addColorStop(0, rgba(P.snowDeep, 0)); q.addColorStop(0.2, rgba(P.snowDeep, 0.5)); q.addColorStop(0.6, rgba(P.snowShade, 0.5)); q.addColorStop(0.8, rgba(P.snowLit, 0.42)); q.addColorStop(1, rgba(P.snowLit, 0));
    l.fillStyle = q; l.fillRect(x, y - 44, 5.3, 92);
  }
  // full size, with a wavy lit horizon edge
  const edge = noise1(seed + 9);
  c.save(); c.beginPath(); c.moveTo(0, H); for (let x = 0; x <= width + 16; x += 16) c.lineTo(x, G + edge(x / 130) * 12); c.lineTo(width + 16, H); c.clip();
  c.imageSmoothingQuality = 'high'; c.drawImage(lo, 0, 0, lo.width, lo.height, 0, y0, width, lo.height / k);
  gouache(c, 0, G + 16, width, H - G - 16, { n: Math.round(width * 3.2), size: 24, angle: 0.04, spread: 0.36, jitter: 0.05, alpha: 0.3, seed: seed + 3, aspect: 0.17 });
  // crisp wind lines on the crests
  ridges.forEach((f, i) => {
    c.fillStyle = rgba(P.snowLit, 0.5 - i * 0.04);
    for (let x = r() * 120; x < width; x += 60 + r() * 190) { const w = 40 + r() * 110, p: number[] = []; for (let s = 0; s <= 6; s++) p.push(x + (w * s) / 6, f(x + (w * s) / 6)); p.length = 14; taper(c, [p[0], p[1], ...p.slice(2)], 0.6, 3.2 + i * 0.25); }
  });
  if (path) for (let x = 8, s = 0; x < width; x += 21 + r() * 7, s++) {
    const y = path(x) + (s % 2 ? 9 : -9) + (r() - 0.5) * 7;
    c.fillStyle = rgba(P.snowDeep, 0.5); blob(c, x, y, 11, 4.6, 0.08); c.fillStyle = rgba(P.snowLit, 0.5); blob(c, x + 1, y + 5, 10, 1.6, 0.08);
  }
  for (let i = 0; i < width * 0.55; i++) {
    const t = r(), y = G + 14 + D * t; c.fillStyle = rgba(P.snowLit, 0.25 + r() * 0.65); const z = 0.5 + r() * (0.7 + t); blob(c, r() * width, y, z, z);
  }
  c.restore();
}

// ───────────────────────────── air ─────────────────────────────
function shared(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void): string {
  if (!scene.textures.exists(key)) { const [cv, c] = canvas(w, h); draw(c); scene.textures.addCanvas(key, cv); }
  return key;
}

/** Live breathing glow for a lantern / fire (additive, over the baked light). */
export function addGlow(scene: Phaser.Scene, x: number, y: number, r: number, color: number, alpha = 0.5, depth: number = FD.glow): Phaser.GameObjects.Image {
  ensureLookTextures(scene);
  const im = scene.add.image(x, y, LOOK_TEX.bloom).setDisplaySize(r * 2, r * 2).setTint(color).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha).setDepth(depth);
  scene.tweens.add({ targets: im, alpha: alpha * 0.78, scale: im.scale * 0.95, duration: 420 + (x % 7) * 60, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  return im;
}

/** Soft shafts of moonlight / sun slanting down from the disc, between the ranks of trees. */
export function addBeams(scene: Phaser.Scene, P: ForestPalette, orb: { x: number; y: number }, ground: number, k = 1): void {
  const key = shared(scene, 'forest.beam', 64, 256, (c) => {
    const im = c.createImageData(64, 256);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 64; x++) {
      const t = y / 255, half = 0.3 + 0.7 * t, u = Math.abs((x - 31.5) / 32) / half, a = u >= 1 ? 0 : Math.pow(1 - u * u, 2) * Math.pow(Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)), 0.9), i = (y * 64 + x) * 4;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = a * 255;
    }
    c.putImageData(im, 0, 0);
  });
  const L = (ground - orb.y) * 1.28;
  [-38, -21, -7, 9, 25].slice(0, lowEnd ? 3 : 5).forEach((deg, i) => {
    const im = scene.add.image(orb.x, orb.y + 20, key).setOrigin(0.5, 0).setAngle(-deg).setDisplaySize(70 + ((i * 53) % 90), L).setTint(P.halo).setBlendMode(Phaser.BlendModes.ADD)
      .setAlpha(P.beams * 0.5 * k).setScrollFactor(0.05, 0).setDepth(i % 2 ? FD.near + 5 : FD.mid + 5);
    scene.tweens.add({ targets: im, alpha: P.beams * 0.2 * k, duration: 3600 + i * 900, delay: i * 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  });
}

/** Slow banks of ground fog between the layers. */
export function addFog(scene: Phaser.Scene, P: ForestPalette, ground: number, k = 1, width = W): void {
  const key = shared(scene, 'forest.fog', 256, 64, (c) => {
    const r = rng(4);
    for (let i = 0; i < 60; i++) {
      const x = 50 + r() * 156, y = 32 + (r() - 0.5) * 22, R = 14 + r() * 30, g = c.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, 'rgba(255,255,255,0.13)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      c.save(); c.translate(x, y); c.scale(1.5, 0.6); c.fillStyle = g; c.fillRect(-R, -R, R * 2, R * 2); c.restore();
    }
  });
  const banks = [[FD.far + 5, 0.2, -95, 210, 1], [FD.mid + 6, 0.42, -66, 190, 0.9], [FD.near + 6, 0.75, -30, 170, 0.75], [FD.world + 5, 1, 12, 120, 0.38]] as const;
  banks.forEach(([depth, f, dy, h, a], i) => {
    if (lowEnd && i === 1) return;
    const w = W + (width - W) * f;
    for (let x = 0; x < w; x += 760) {
      const im = scene.add.image(x + 380 + i * 90, ground + dy, key).setDisplaySize(1250, h).setTint(mix(P.haze, P.halo, 0.45)).setAlpha(P.fog * a * k).setScrollFactor(f, 0).setDepth(depth);
      scene.tweens.add({ targets: im, x: im.x - 130 + i * 40, alpha: im.alpha * 0.65, duration: 11000 + i * 2600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
  });
}

/** Near-black, out-of-focus boughs hanging into the top corners (and a passing trunk in wide worlds). */
function addFrame(scene: Phaser.Scene, P: ForestPalette, upload: (n: string, c: HTMLCanvasElement) => string, seed: number, span: number, trunks: number[]): void {
  const [cv, c] = canvas(440, 360), r = rng(seed + 501), Q: ForestPalette = { ...P, dark: P.ink, needle: mix(P.ink, P.dark, 0.7), needleLit: mix(P.dark, P.needle, 0.6), snowLit: mix(P.snowShade, P.snow, 0.35), snow: P.snowShade, snowShade: P.snowDeep, snowDeep: mix(P.snowDeep, P.ink, 0.6) };
  c.lineCap = 'round';
  bough(c, r, Q, -30, 6, 250, 40, 62, 0.95, 0.7, 0.5); bough(c, r, Q, -30, 20, 330, 118, 66, 0.95, 0.75, 0.5); bough(c, r, Q, -30, 70, 200, 220, 62, 0.95, 0.6, 0.5);
  const key = upload('frame', soften(cv, 0.5)), y = -24;
  const put = (x: number, flip: boolean, f: number) => {
    const im = scene.add.image(x, y, key).setOrigin(flip ? 1 : 0, 0).setFlipX(flip).setScale(2.1).setScrollFactor(f, 0).setDepth(FD.front);
    scene.tweens.add({ targets: im, angle: flip ? -1.4 : 1.4, duration: 4200 + (flip ? 700 : 0), yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  };
  const F = 1.25; put(-60, false, F); put(W + 60 + span * F, true, F);
  if (trunks.length) {
    const [tv, t] = canvas(200, H);
    trunk(t, r, Q, (k) => [100 + Math.sin(k * 4 + 1) * 17 + (k - 0.5) * 26, H - k * H], (k) => lerp(112, 66, k) + 26 * Math.pow(1 - k, 9), () => mix(P.ink, P.bark, 0.55), 1, 2);
    const tk = upload('fgtrunk', soften(tv, 0.25));
    for (const wx of trunks) scene.add.image(W / 2 + (wx - W / 2) * 1.45, 0, tk).setOrigin(0.5, 0).setScale(4).setScrollFactor(1.45, 0).setDepth(FD.front + 1);
  }
}

/** Quiet snowfall in two depths. Screen-space, so it works with a scrolling camera. */
export function addForestSnow(scene: Phaser.Scene, density = 1): void {
  const mk = (tex: string, s: [number, number], vy: number, freq: number, a: number, depth: number) => {
    const e = scene.add.particles(0, -30, tex, {
      x: { min: -60, max: W + 60 }, speedY: { min: vy * 0.7, max: vy * 1.2 }, speedX: { min: -14, max: 22 }, scale: { min: s[0], max: s[1] }, alpha: { min: a * 0.5, max: a },
      lifespan: ((H + 80) / (vy * 0.7)) * 1000, frequency: freq / density, tint: 0xe8f2ff,
    }).setScrollFactor(0).setDepth(depth);
    e.fastForward((H / vy) * 1000, 60);
  };
  mk('dot', [0.06, 0.15], 58, lowEnd ? 360 : 210, 0.75, FD.near + 8);
  mk('dot', [0.14, 0.3], 96, lowEnd ? 420 : 260, 0.85, 1200);
  mk('bokeh', [0.4, 1], 150, 1500, 0.3, FD.front + 5);
}

/** Tiny crystals that catch the light on the snow. */
export function addSnowSparkle(scene: Phaser.Scene, P: ForestPalette, ground: number, width = W): void {
  scene.add.particles(0, 0, 'spark', {
    x: { min: 0, max: width }, y: { min: ground + 30, max: H - 20 }, lifespan: 1100, frequency: 170 * (W / width) + 10, scale: { start: 0.42, end: 0, ease: 'Sine.easeIn' }, alpha: { start: 0.95, end: 0 }, rotate: { min: 0, max: 60 },
    tint: [0xffffff, P.snowLit, P.halo], blendMode: 'ADD',
  }).setDepth(FD.world + 6);
}
