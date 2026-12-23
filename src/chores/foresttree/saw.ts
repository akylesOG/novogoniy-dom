import Phaser from 'phaser';
import { applyCinematicLook } from '../../core/look';
import { FONT_UI, H, W, hex } from '../../core/style';
import { addForest, blob, bury, canvas, glassButton, glassLabel, lightKid, mix, paintBush, paintStump, shedSnow, snowLoad, rng } from '../../forest';
import { createKid } from '../../kid';
import { addTex, axeTex, bake, birdTex, buzz, createForester, kidArms, paintRings, paintTrunkPiece, sledTex, snowmanTex, thermosTex, wedgeTex } from './art';
import type ForestTreeScene from './Scene';
import type { Zone } from './Scene';
import { note } from './sfx';
import { paintSpec } from './trees';

type Img = Phaser.GameObjects.Image;
type Phase = 'pick' | 'saw' | 'jam' | 'wedge' | 'rock' | 'fall' | 'down' | 'rings' | 'tie' | 'way';
const D2R = Math.PI / 180;

/** STAGE 2 — notch, two-handed saw, the fall, rope. The camera is one zoomable container: close on the blade, wide for the fall. */
export function buildSaw(s: ForestTreeScene): void {
  const R = s.run, WW = 1040, TX = WW / 2, B = Math.round(H * 0.75), PX = Math.min(200, (B - 215) / 3.1), CUT = B - 36, r0 = 23, tree = R.tree, L = tree.hm * PX;
  const zoneAt = (d: number) => TX + d * 262, kind = (d: number): Zone => (d < 0 ? R.zones.l : R.zones.r);
  const F = addForest(s, {
    id: 'foresttree', seed: 33, width: WW, ground: B - 46, density: 1.3, orb: { x: 0.62, y: 0.18 }, clearings: [{ x: TX, w: WW + 200 }], frame: false,
    paint: (c, P) => { for (const [x, y, k] of [[60, 0.9, 0], [330, 0.95, 1], [700, 0.94, 0], [960, 0.9, 1]]) { const b = paintBush(k ? 'bush' : 'grass', P, x, 92); c.drawImage(b.img, x - b.cx, H * y - b.base); bury(c, P, x, H * y, 96); } },
  });
  const P = F.P, box = (o: Phaser.GameObjects.Container) => o.setBlendMode(Phaser.BlendModes.NORMAL);

  // ── what lies on each side
  const zoneSpr: Record<string, Img[]> = { '-1': [], '1': [] };
  for (const d of [-1, 1]) {
    const x = zoneAt(d), k = kind(d), add = (key: string, X: number, Y: number, sc: number) => { const i = s.add.image(X, Y, key).setOrigin(0.5, 1).setScale(sc).setDepth(40); zoneSpr[d].push(i); return i; };
    if (k === 'young') for (let i = 0; i < 3; i++) { const key = `sap${i}`, b = paintBush('sapling', P, i + 2, 74 + i * 12); add(addTex(s, `${key}.${d}`, b.img), x + (i - 1) * 86, B + 14 + (i % 2) * 12, 1).setOrigin(0.5, b.base / b.img.height); }
    else if (k === 'stump') { const [cv, c] = canvas(240, 150); paintStump(c, P, 120, 120, 1.15, 4); add(addTex(s, `stump.${d}`, cv), x, B + 44, 1); }
    else if (k === 'lunch') add(thermosTex(s), x, B + 22, 0.62 / 1.4 * 1.4).setTint(P.sprite);
    else if (k === 'snowman') add(snowmanTex(s, P), x, B + 26, 0.66);
    if (k === 'drift' || k === 'lunch') { const [cv, c] = canvas(420, 150), r = rng(8); snowLoad(c, r, P, [[50, 118], [120, 84], [205, 66], [300, 82], [372, 118]], () => 74, 1, 0.05); snowLoad(c, r, P, [[30, 128], [210, 112], [390, 128]], () => 52, 1, 0.1); bury(c, P, 210, 128, 330); add(addTex(s, `drift.${d}`, cv), x + (k === 'lunch' ? d * 60 : 0), B + 40, k === 'lunch' ? 0.7 : 1).setDepth(38); }
  }

  // ── the tree: painted crown + a crisp trunk piece, hinged on the stump
  const p = paintSpec(tree, P, { px: L, stem: 0.2, trunk: r0 * 1.7, dust: 0.75 }), stump = s.add.image(TX, B + 12, addTex(s, 'cutstump', paintTrunkPiece(P, r0 * 2, B + 12 - CUT, 2.2, 5, 1))).setOrigin(0.5, 1).setScale(1 / 2.2).setDepth(50); s.add.image(TX, B + 10, bake(s, 'foot', 200, 60, (c) => bury(c, P, 100, 24, 130), 1.5)).setOrigin(0.5, 0.4).setScale(1 / 1.5).setDepth(53);
  const face = s.add.image(TX, CUT, bake(s, 'face', 60, 22, (c) => { c.fillStyle = '#6a4636'; blob(c, 30, 11, 25, 9.5); c.fillStyle = '#edc48e'; blob(c, 30, 10, 22.5, 8); c.strokeStyle = 'rgba(150,96,54,0.7)'; c.lineWidth = 1; for (const q of [5, 10, 15, 19]) { c.beginPath(); c.ellipse(29, 10, q, q * 0.36, 0, 0, 7); c.stroke(); } }, 2.4)).setScale(1 / 2.4).setDepth(51).setAlpha(0);
  const trunkKey = addTex(s, 'trunk', paintTrunkPiece(P, r0 * 2, L * 0.25, 2.2, 6)), cone = s.add.container(TX, CUT).setDepth(56); box(cone);
  const crown = s.add.image(0, 6, addTex(s, 'crown', p.bare)).setOrigin(p.cx / p.bare.width, p.base / p.bare.height), piece = s.add.image(0, 0, trunkKey).setOrigin(0.5, 1).setScale(1 / 2.2), notch = s.add.graphics();
  cone.add([piece, crown, notch]);
  let dir: -1 | 1 = R.fall, hinge = 0, ang = 0;
  const setHinge = (d: number) => { hinge = d * r0 * 0.75; cone.x = TX + hinge; crown.x = piece.x = notch.x = -hinge; };
  const lean0 = R.lean * 2.2; cone.angle = lean0;
  const slit = s.add.graphics().setDepth(57), bladeG = s.add.graphics().setDepth(55), bladeF = s.add.graphics().setDepth(58), gripG = s.add.graphics().setDepth(71), sawdust = s.add.image(TX, B + 9, 'dot').setTint(0xe9c88f).setDisplaySize(2, 2).setDepth(54);
  const dust = s.add.particles(0, 0, 'dot', { speedX: { min: -50, max: 50 }, speedY: { min: -70, max: -10 }, gravityY: 330, lifespan: { min: 300, max: 620 }, scale: { min: 0.05, max: 0.15 }, alpha: { start: 1, end: 0.6 }, tint: [0xf4d9a6, 0xe5b878, 0xfff0cf], emitting: false }).setDepth(59);
  const gold = s.add.particles(0, 0, 'spark', { speed: { min: 20, max: 90 }, lifespan: 500, scale: { start: 0.22, end: 0 }, tint: 0xffd98a, blendMode: 'ADD', emitting: false }).setDepth(60);
  const chips = s.add.particles(0, 0, 'px', { speedX: { min: -150, max: 150 }, speedY: { min: -210, max: -60 }, gravityY: 620, lifespan: 700, scaleX: { min: 5, max: 12 }, scaleY: { min: 3, max: 5 }, rotate: { start: 0, end: 420 }, tint: [0xf0cf98, 0xd7a062, 0x8a5b3c], emitting: false }).setDepth(61);

  // ── sawyers, knee-deep
  const kx0 = TX - 124, fx0 = TX + 138, kid = createKid(s, kx0, B + 32, { scale: 0.5, idle: true }).setDepth(70); lightKid(s, P, kid);
  const fo = createForester(s, P, fx0, B + 70, 0.53).setDepth(69); fo.scaleX = -0.53;
  const bank = s.add.image(TX, B + 30, bake(s, 'bank', 560, 150, (c) => { for (let i = 0; i < 9; i++) bury(c, P, 60 + i * 55, 44 + (i % 2) * 9, 150); for (let i = 0; i < 7; i++) bury(c, P, 90 + i * 64, 80, 190); }, 1.4)).setOrigin(0.5, 0.2).setScale(1 / 1.4).setDepth(75);
  const pecker = s.add.image(0, 0, birdTex(s)).setScale(0.36).setTint(0xff9a8a).setDepth(72).setVisible(false);
  const lamp = s.add.image(TX - 66, B + 34, bake(s, 'lamp', 44, 64, (c) => { c.fillStyle = '#2b2430'; c.beginPath(); c.moveTo(7, 20); c.lineTo(22, 7); c.lineTo(37, 20); c.fill(); c.fillRect(7, 48, 30, 8); const g = c.createRadialGradient(22, 36, 2, 22, 34, 20); g.addColorStop(0, '#fffbe0'); g.addColorStop(0.4, '#ffd977'); g.addColorStop(1, '#f2812c'); c.fillStyle = g; c.fillRect(10, 20, 24, 28); c.fillStyle = '#2b2430'; c.fillRect(8, 20, 3, 28); c.fillRect(33, 20, 3, 28); }, 2)).setOrigin(0.5, 1).setScale(0.5 * 0.85).setDepth(76);
  s.add.image(lamp.x, lamp.y - 12, 'glow').setDisplaySize(330, 240).setTint(0xff9438).setBlendMode(Phaser.BlendModes.ADD).setAlpha(0.42 * P.warmth).setDepth(77);

  applyCinematicLook(s, { phase: P.phase, grain: 0.1, vignette: 1.1 });

  // ── the camera: everything below the grain moves into one container, grouped by parallax
  const world = box(s.add.container(0, 0)).setDepth(0), groups: { c: Phaser.GameObjects.Container; f: number }[] = [];
  const adopt = () => {
    const list = (s.children.list as (Phaser.GameObjects.GameObject & { depth: number; scrollFactorX: number })[]).filter((o) => o !== (world as unknown) && o.depth < 1980).sort((a, b) => a.depth - b.depth);
    if (!groups.length) { for (const o of list) { const f = o.scrollFactorX; let g = groups[groups.length - 1]; if (!g || g.f !== f) { g = { c: box(s.add.container(0, 0)), f }; groups.push(g); world.add(g.c); } g.c.add(o); } main = groups.reduce((a, g) => (g.c.list.includes(stump) ? g : a), groups[0]).c; }
    else for (const o of list) { main.add(o); } main.sort('depth');
  };
  let main!: Phaser.GameObjects.Container; adopt();
  const view = { x: TX, y: H / 2, z: 1, dip: 0, dv: 0 };
  const place = () => { const z = Math.max(1, view.z), hx = W / 2 / z, hy = H / 2 / z, x = Phaser.Math.Clamp(view.x, hx, WW - hx), y = Phaser.Math.Clamp(view.y, hy, H - hy); world.setScale(z).setPosition(W / 2 - x * z, H / 2 - y * z + view.dip); for (const g of groups) g.c.x = (x - W / 2) * (1 - g.f); };
  const look = (x: number, y: number, z: number, ms: number, ease = 'Sine.easeInOut') => { s.tweens.killTweensOf(view); s.tweens.add({ targets: view, x, y, z, duration: ms, ease }); };
  const scr = (x: number, y: number) => ({ x: world.x + x * world.scaleX, y: world.y + y * world.scaleY });
  const say = (k: string, v?: Record<string, string | number>, ms = 0) => { const q = scr(fo.x, fo.y - 238); s.talk.say(s.tr(k, v), q.x, Math.max(s.ui.top + 290, q.y), ms); };

  // ── state
  let ph: Phase = 'pick', S = 0.85, mine = true, t = 0, Th = 0.66 - R.level * 0.02, D = 0, pull = 0, against = 0, push = 0, bend = 0, bendV = 0, combo = 0, idx = 0, chopN = 0, blind = false, hitN = 0, theta = 0, vth = 0, tRock = 0, swirl = 0, lastA: number | null = null, sang = false, idle = 0, tilt = 0, first = true, ended = false;
  const need = s.fast ? 4 : Math.round(21 + (tree.hm - 1.5) * 4 + R.level * 0.5), evs = { snow: R.r() < 0.55 || s.rare, bird: R.r() < 0.13 || s.rare, c1: false, c2: false, sn: false, bd: false, wd: false };

  // ── year rings: how much is left
  const RR = 62, ring = box(s.add.container(W / 2, s.ui.bottom - 62)).setDepth(2040).setAlpha(0), rc = bake(s, 'rings', 150, 150, (c) => { c.translate(75, 75); paintRings(c, 70, Math.round(tree.hm * 6), tree.seed); }, 2), ringG = s.add.graphics();
  ring.add([s.add.circle(0, 0, RR + 10, 0x1d2333, 0.55), s.add.image(0, 0, rc).setScale(RR / 140), ringG]);
  const drawRing = () => {
    ringG.clear(); const e = -dir * RR, x = e + dir * (2 * RR - 20) * Math.min(1, D), n = 14, poly: Phaser.Math.Vector2[] = [];
    for (let i = 0; i <= n; i++) { const q = e + ((x - e) * i) / n; poly.push(new Phaser.Math.Vector2(q, -Math.sqrt(Math.max(0, RR * RR - q * q)))); } for (let i = n; i >= 0; i--) { const q = e + ((x - e) * i) / n; poly.push(new Phaser.Math.Vector2(q, Math.sqrt(Math.max(0, RR * RR - q * q)))); }
    ringG.fillStyle(0x3a2434, 0.62).fillPoints(poly, true); ringG.fillStyle(0x2a1c30, 0.9).fillTriangle(dir * (RR + 1), -26, dir * (RR + 1), 26, dir * (RR - 20), 0);
    const h = Math.sqrt(Math.max(0, RR * RR - x * x)) + 9; ringG.lineStyle(6, 0xdbe6f4, 1).lineBetween(x, -h, x, h).lineStyle(2, 0x7d8ba6, 1).lineBetween(x + dir * 3, -h, x + dir * 3, h);
  };

  // ── the blade
  const handle = (d: number) => ({ x: TX + S * 25 + d * 84, y: CUT - 2 + bend * -7 * (d < 0 ? 1 : 0.6) });
  const bladePt = (q: number): [number, number] => { const a = handle(-1), b = handle(1), k = (q + 1) / 2; return [a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k - Math.sin(Math.PI * k) * bend * 26 * (Math.abs(q) < 0.28 ? 0.35 : 1)]; };
  const drawSaw = () => {
    bladeG.clear(); bladeF.clear(); gripG.clear(); slit.clear(); if (ph !== 'saw' && ph !== 'jam' && ph !== 'wedge') return;
    const N = 34, hh = 15, sing = combo >= 8, deep = Math.min(1, D * 5), inX = (x: number) => Math.abs(x - TX) < r0 - 1;
    // chord of the cut on the round trunk: a short bite first, then the whole width
    const ch = D <= 0 ? 0 : Math.min(r0, r0 * Math.sqrt(1 - Math.pow(1 - Math.min(1, D * 2.6), 2)));
    if (ch) { slit.fillStyle(0x24141f, 1).fillRect(TX - ch, CUT - 2.6, ch * 2, 4.4).fillStyle(0xe9bf86, 1).fillRect(TX - ch, CUT + 1.6, ch * 2, 1.3).fillRect(TX - ch, CUT - 3.6, ch * 2, 1.1); }
    for (const [g, front] of [[bladeG, false], [bladeF, true]] as const) for (let i = 0; i < N; i++) {
      const q0 = (i / N) * 2 - 1, q1 = ((i + 1) / N) * 2 - 1, [x0, y0] = bladePt(q0), [x1, y1] = bladePt(q1), inside = inX((x0 + x1) / 2); if (inside && !front) continue; if (!inside && front) continue;
      const w = (q: number) => hh * (0.72 + 0.28 * Math.cos(q * 1.5)), top = inside ? 1 - deep * 0.86 : 1, a0 = y0 - w(q0) * 0.62 * top, a1 = y1 - w(q1) * 0.62 * top, b0 = y0 + w(q0) * 0.38 * (inside ? 1 - deep * 0.7 : 1), b1 = y1 + w(q1) * 0.38 * (inside ? 1 - deep * 0.7 : 1);
      g.fillStyle(inside ? 0x8193b3 : 0x64779b, 1).fillPoints([{ x: x0, y: a0 }, { x: x1 + 0.3, y: a1 }, { x: x1 + 0.3, y: b1 }, { x: x0, y: b0 }] as Phaser.Math.Vector2[], true);
      g.fillStyle(sing ? 0xffe9b0 : 0xe9f3ff, 0.95).fillPoints([{ x: x0, y: a0 }, { x: x1 + 0.3, y: a1 }, { x: x1 + 0.3, y: a1 + 2 }, { x: x0, y: a0 + 2 }] as Phaser.Math.Vector2[], true);
      if (!inside || deep < 0.6) for (let j = 0; j < 2; j++) { const u = x0 + ((x1 - x0) * (j + 0.5)) / 2, v = b0 + ((b1 - b0) * (j + 0.5)) / 2; g.fillStyle(0x64779b, 1).fillTriangle(u - 1.9, v - 0.8, u + 1.9, v - 0.8, u, v + 5); }
    }
    for (const d of [-1, 1]) { const h = handle(d); gripG.fillStyle(0x6b4330, 1).fillRoundedRect(h.x - 4, h.y - 21, 8, 30, 3.5).fillStyle(0xc98e58, 1).fillRoundedRect(h.x - 2.5, h.y - 20, 3.4, 28, 1.6); }
  };
  const grips = () => {
    // arms reach for the handles, bodies rock with the blade
    const on = ph === 'saw' || ph === 'jam', kr = (kid.list[1] as Phaser.GameObjects.Container).list as Phaser.GameObjects.Container[]; if (!on) { for (const m of [kr[3], kr[4], fo.armL, fo.armR]) m.scaleY = Math.abs(m.scaleX); return; } const a = handle(-1), b = handle(1);
    kid.x = kx0 + S * 9; kid.angle = 3 + S * 9 + bend * 4; fo.x = fx0 + S * 8; fo.angle = -3 + S * 8; fo.rig.x = 0;
    // aim each arm from its real shoulder and stretch it a little, so the hand closes on the handle (len = shoulder → palm)
    const wm = gripG.getWorldTransformMatrix(), reach = (arm: Phaser.GameObjects.Container | Phaser.GameObjects.Image, len: number, h: { x: number; y: number }, dy: number) => {
      const w = wm.transformPoint(h.x, h.y + dy), q = arm.parentContainer.getWorldTransformMatrix().applyInverse(w.x, w.y), dx = q.x - arm.x, y = q.y - arm.y, base = Math.abs(arm.scaleX);
      arm.angle = Math.atan2(-dx, y) / D2R; arm.scaleY = base * Phaser.Math.Clamp(Math.hypot(dx, y) / len, 0.72, 1.35);
    };
    reach(kr[3], 88, a, -2); reach(kr[4], 88, a, -12);
    reach(fo.armR, 132, b, -2); reach(fo.armL, 132, b, -12);
  };

  // ── guide arrow for the first strokes
  const guide = s.add.text(0, 0, '⟵', { fontFamily: FONT_UI, fontSize: '92px', fontStyle: 'bold', color: '#ffd98c', stroke: hex(0x1d2333), strokeThickness: 10 }).setOrigin(0.5).setDepth(2045).setAlpha(0);
  const comboT = s.add.text(W / 2, 0, '', { fontFamily: FONT_UI, fontSize: '40px', fontStyle: 'bold', color: '#ffe2a0', stroke: hex(0x1d2333), strokeThickness: 8 }).setOrigin(0.5).setDepth(2045).setAlpha(0);

  // ── 1. which side? tap = the axe bites there
  const marks: Phaser.GameObjects.Container[] = [], axe = s.add.image(0, 0, axeTex(s)).setOrigin(0.86, 0.7).setScale(0.36).setVisible(false).setDepth(80); adopt();
  const pickView = () => look(TX, B - H * 0.19, 1.14, 10);
  const startPick = () => {
    ph = 'pick'; pickView(); s.hint('h.side'); kid.setPosition(TX - 70, B + 46); fo.setPosition(TX + 92, B + 52); kidArms(kid, 14, -14);
    for (const d of [-1, 1]) {
      const c = glassLabel(s, P, 0, 0, s.tr('zone.' + kind(d)), { size: 27, accent: P.warm }), arrow = s.add.text(0, -62, d < 0 ? '⟵' : '⟶', { fontFamily: FONT_UI, fontSize: '64px', fontStyle: 'bold', color: '#ffd98c', stroke: '#1d2333', strokeThickness: 8 }).setOrigin(0.5); c.add(arrow); const q = scr(TX + d * 205, B + 92);
      c.setPosition(Phaser.Math.Clamp(q.x, c.w / 2 + 12, W - c.w / 2 - 12), q.y).setDepth(2042); s.tweens.add({ targets: arrow, x: d * 14, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }); marks.push(c);
    }
    s.time.delayedCall(250, () => say(R.lean ? (R.lean === (kind(1) === 'drift' || kind(1) === 'lunch' ? 1 : -1) ? 'side' : 'lean') : 'side'));
  };
  const chop = (d: -1 | 1) => {
    if (chopN < 0 || axe.getData('busy')) return;
    if (!chopN) { dir = d; R.fall = d; setHinge(d); marks.forEach((m) => s.tweens.add({ targets: m, alpha: 0, duration: 200, onComplete: () => m.destroy() })); s.hint('h.chop'); fo.setPosition(TX + d * 104, B + 52); fo.scaleX = -d * 0.53; kid.setPosition(TX - d * 92, B + 46); look(TX + d * 14, CUT - H * 0.075, 1.75, 380); }
    axe.setData('busy', true).setVisible(true).setFlipX(d < 0).setOrigin(d < 0 ? 0.14 : 0.86, 0.7).setPosition(TX + d * 78, CUT + 6).setAngle(d * 70); fo.armL.angle = fo.armR.angle = -120;
    // art faces left: mirror for the left side so the edge always meets the trunk
    axe.setFlipX(d < 0).setOrigin(d < 0 ? 0.14 : 0.86, 0.7);
    s.tweens.add({ targets: axe, angle: -d * 8, duration: 130, delay: 60, ease: 'Quad.easeIn', onComplete: () => {
      chopN++; s.snd('ft.thunk', 0.9, 0.9 + chopN * 0.07); s.snd('chop', 0.6); buzz(35); chips.explode(10, TX + d * (r0 - 2), CUT - 6); view.dv += 40; vth += d * 0; s.tweens.add({ targets: cone, angle: cone.angle - d * 0.7, duration: 60, yoyo: true }); drawNotch(chopN / 3); fo.armL.angle = fo.armR.angle = -40;
      s.tweens.add({ targets: axe, angle: d * 60, duration: 190, ease: 'Sine.easeOut', onComplete: () => { axe.setData('busy', false); if (chopN >= 3) { chopN = -1; axe.setVisible(false); startSaw(); } } });
    } });
  };
  const drawNotch = (k: number) => { notch.clear().fillStyle(0x2a1a22, 1).fillTriangle(dir * (r0 + 1), -19 * k, dir * (r0 + 1), 1, dir * (r0 - 17 * k), 1).fillStyle(0xedc48e, 1).fillTriangle(dir * (r0 + 1), -19 * k, dir * (r0 - 17 * k), 1, dir * (r0 + 1), -11 * k); };

  // ── 2. the saw
  const startSaw = () => {
    ph = 'saw'; s.hint(''); s.talk.hush(); fo.scaleX = -0.53; s.tweens.killTweensOf([fo, kid]); kid.setPosition(kx0, B + 32); fo.setPosition(fx0, B + 70); fo.setDepth(69); main.sort('depth'); look(TX + 6, CUT - H * 0.07, 1.84, 520, 'Cubic.easeInOut'); s.tweens.add({ targets: ring, alpha: 1, duration: 300, delay: 300 }); drawRing(); s.snd('scrape', 0.4);
    s.time.delayedCall(420, () => { s.hint('h.pull'); say('pull'); });
  };
  const bite = (v: number, amt: number) => { // called while the blade moves
    const x = TX + (v > 0 ? 1 : -1) * r0; if (Math.random() < Math.min(1, Math.abs(v) * 0.24)) { dust.explode(combo >= 8 ? 3 : 2, x, CUT + 2); if (combo >= 8 && Math.random() < 0.4) { gold.explode(1, x, CUT); } } D = Math.min(1, D + amt); const w = 16 + D * 74; sawdust.setDisplaySize(w, w * 0.3);
  };
  const jam = (k: string) => { if (ph !== 'saw') return; ph = 'jam'; R.strokes++; t = 0; combo = 0; s.snd('ft.boing', 1, 0.9 + Math.random() * 0.2); s.snd('wrong', 0.35); buzz([25, 40, 25]); say(k); fo.brows(1); s.hint('h.letgo'); s.tweens.add({ targets: comboT, alpha: 0, duration: 200 }); };
  const endMine = () => {
    const k = t / Th, ok = first || (k > 0.5 && k < 1.75), sweet = first || (k > 0.68 && k < 1.42); first = false; R.strokes++; if (ok) { R.good++; combo++; R.combo = Math.max(R.combo, combo); } else { if (combo > 5) say(k > 1 ? 'slow' : 'quick'); combo = 0; }
    if (combo >= 3) { comboT.setText(combo === 8 ? s.tr('sings') : `×${combo}`).setPosition(W / 2, scr(0, CUT).y - 250).setAlpha(1).setScale(1.35); s.tweens.killTweensOf(comboT); s.tweens.add({ targets: comboT, scale: 1, duration: 200, ease: 'Back.easeOut' }); s.tweens.add({ targets: comboT, alpha: 0, delay: 650, duration: 350 }); } if (combo === 8) { s.snd('sparkle', 0.5); fo.brows(1); const q = scr(TX, CUT); s.fx.sparkle(q.x, q.y, 0xffd98a, 12); }
    if (sweet) buzz(12); if (R.strokes >= 3) s.hint(''); Th = Phaser.Math.Clamp(Phaser.Math.Linear(Th, t, 0.3), 0.4, 0.78) * (combo > 4 ? 0.985 : 1); mine = false; t = 0; pull = 0; against = 0; sang = false; stroke(false);
  };
  const stroke = (my: boolean) => { s.snd('ft.saw', 0.55 + Math.min(0.3, combo * 0.04), Phaser.Math.Clamp(0.5 / Th, 0.75, 1.3) * (my ? 1 : 0.92), my ? -0.25 : 0.25); if (combo > 0) { s.snd('ft.sing', 0.45 + Math.min(0.5, combo * 0.07), note(idx)); idx++; if (combo >= 8 && idx % 2) { const q = scr(TX + (my ? -40 : 40), CUT - 40), n = s.add.text(q.x, q.y, idx % 4 > 1 ? '♪' : '♫', { fontFamily: FONT_UI, fontSize: '46px', color: '#ffe2a0' }).setOrigin(0.5).setDepth(2044); s.tweens.add({ targets: n, y: q.y - 170, x: q.x + (my ? -50 : 50), alpha: 0, angle: my ? -20 : 20, duration: 1000, onComplete: () => n.destroy() }); } } else idx = idx - (idx % 7); if (pecker.visible && !my) { s.snd('ft.knock', 0.7); s.tweens.add({ targets: pecker, angle: 26, duration: 40, yoyo: true, repeat: 4 }); } };

  // ── things that happen while sawing
  const lump = () => { evs.sn = true; blind = true; s.snd('splat', 0.7); buzz(40); fo.snow.setVisible(true).setAlpha(1).setScale(1.1); const q = scr(fo.x, fo.y - 220); s.fx.puff(q.x, q.y, P.snowLit, 14); say('dark', undefined, 2600); s.hint('h.brush'); s.time.delayedCall(4200, unblind); };
  const unblind = () => { if (!blind) return; blind = false; t = 0; fo.snow.setVisible(false); const q = scr(fo.x, fo.y - 210); for (let i = 0; i < 2; i++) s.fx.puff(q.x + i * 30, q.y, P.snowLit, 14); s.snd('snowstep', 0.6, 1.2); s.hint(''); say('light'); };
  const wedge = () => { evs.wd = true; ph = 'wedge'; hitN = 0; combo = 0; say('pinch'); s.snd('ft.creak', 0.7, 0.8); s.hint('h.wedge'); const d = -dir, w = s.add.image(TX + d * (r0 + 22), CUT, wedgeTex(s)).setScale(0.3 * d, 0.3).setOrigin(0, 0.5).setDepth(62); w.x = TX + d * (r0 + 6); wedgeI = w; adopt(); look(TX + d * 10, CUT - H * 0.05, 2.3, 300); };
  let wedgeI: Img | undefined;
  const hammer = () => { if (!wedgeI) return; hitN++; s.snd('ft.thunk', 1, 0.7 + hitN * 0.15); buzz(40); view.dv += 60; wedgeI.x -= -dir * 6; s.tweens.add({ targets: wedgeI, scaleY: 0.36, duration: 60, yoyo: true }); chips.explode(5, TX - dir * r0, CUT); tilt += 0.7; s.snd('ft.creak', 0.3 + hitN * 0.1, 0.9 + hitN * 0.1); if (hitN >= 3) { ph = 'saw'; mine = true; t = 0; pull = 0; first = true; say('good'); s.hint(''); look(TX + 6, CUT - H * 0.066, 2.02, 300); } };

  // ── 3. rock it over
  const crack = () => {
    ph = 'rock'; tRock = 0; theta = 1.5; vth = 5; s.snd('ft.crack', 1); buzz([30, 30, 60]); view.dv += 160; s.tweens.add({ targets: [ring, guide, comboT], alpha: 0, duration: 200 }); wedgeI?.destroy(); wedgeI = undefined; face.setAlpha(1); pecker.visible && s.tweens.add({ targets: pecker, x: pecker.x + 300, y: pecker.y - 300, duration: 900, onComplete: () => pecker.setVisible(false) });
    fo.scaleX = dir > 0 ? 0.53 : -0.53; kid.angle = fo.angle = 0; kid.setPosition(TX - dir * 62, B + 44); fo.setPosition(TX - dir * 128, B + 56); kid.lookAt(TX + dir * 100); main.sort('depth');
    look(TX + dir * 70, B - H * 0.18, 1.22, 700, 'Cubic.easeOut'); s.hint(dir > 0 ? 'h.rockR' : 'h.rockL'); say('rock');
  };
  const fall = () => { ph = 'fall'; s.hint(''); vth = Math.max(vth, 8); const q = scr(TX - dir * 90, B - 230); s.talk.say(s.tr('timber'), q.x, q.y, 1500); s.snd('ft.creak', 1, 0.7); s.snd('ft.crack', 0.7, 0.8); fo.pose(150, -150, 200); look(TX + dir * 165, B - H * 0.17, 1.2, 1100); s.time.delayedCall(620, () => s.snd('ft.fall', 1)); if (dir !== R.fall) s.time.delayedCall(300, () => fo.brows(1)); };
  const cloud = s.add.particles(0, 0, 'bokeh', { speedX: { min: -230, max: 230 }, speedY: { min: -330, max: -20 }, gravityY: 130, lifespan: { min: 900, max: 2300 }, scale: { start: 1, end: 5 }, alpha: { start: 0.85, end: 0 }, tint: [P.snowLit, P.snow, mix(P.snow, P.snowLit, 0.5)], emitting: false }).setDepth(120);
  const clods = s.add.particles(0, 0, 'dot', { speedX: { min: -320, max: 320 }, speedY: { min: -560, max: -120 }, gravityY: 780, lifespan: 1300, scale: { min: 0.2, max: 0.9 }, tint: [P.snowLit, P.snow], emitting: false }).setDepth(121); adopt();
  const land = () => {
    const z = kind(dir), hard = z !== 'drift' && z !== 'lunch'; ph = 'down'; R.hit = z; R.cond = z === 'young' ? 0.93 : z === 'stump' ? 0.86 : z === 'snowman' ? 0.95 : 1; if (hard) R.cond -= 0;
    s.snd('ft.boom', 1); if (hard) { s.snd('ft.snap', 0.9); s.time.delayedCall(90, () => s.snd('ft.snap', 0.7, 0.8)); } buzz([60, 40, 160]); view.dv += 620;
    for (let i = 0; i < 6; i++) s.time.delayedCall(i * 26, () => { const x = TX + dir * (60 + (L * i) / 6); cloud.explode(15 + i, x, B + 6); clods.explode(11, x, B + 6); });
    const veil = s.add.rectangle(W / 2, H / 2, W, H, P.snowLit, 0).setDepth(1985); s.tweens.add({ targets: veil, fillAlpha: 0.5, duration: 90, yoyo: true, hold: 60, onComplete: () => veil.destroy() }); // soft snow-white breath
    for (let i = 0; i < 4; i++) s.time.delayedCall(180 + i * 170, () => { shedSnow(s, P, TX + (i % 2 ? 1 : -1) * (90 + i * 95), B - 330 - i * 60, B - 20, 110); adopt(); });
    for (const o of zoneSpr[dir]) { if (o.depth === 38) { s.tweens.add({ targets: o, scaleY: o.scaleY * 0.62, duration: 130, ease: 'Quad.easeOut' }); continue; }
      if (z === 'snowman') { s.tweens.add({ targets: o, scaleY: 0.12, scaleX: 0.95, duration: 120 }); } else if (z === 'lunch') s.tweens.add({ targets: o, scaleY: 0.12, scaleX: 0.85, duration: 100 }); else if (z === 'young') s.tweens.chain({ targets: o, tweens: [{ scaleY: 0.2, duration: 90 }, { scaleY: 0.2, duration: 900 }, { scaleY: 0.92, angle: dir * 9, duration: 900, ease: 'Elastic.easeOut' }] }); }
    s.tweens.add({ targets: cone, y: CUT + (z === 'stump' ? 6 : 28), duration: 260, delay: 60, ease: 'Bounce.easeOut' });
    fo.snow.setVisible(true).setAlpha(1).setScale(1.25); fo.pose(8, -8, 200); fo.rig.y = 74; kid.y = B + 76;
    s.time.delayedCall(1150, () => { s.tweens.add({ targets: fo.rig, y: 0, duration: 260, ease: 'Back.easeOut' }); s.tweens.add({ targets: kid, y: B + 50, duration: 260, delay: 160, ease: 'Back.easeOut' }); s.snd('pop', 0.6); fo.snow.setVisible(false); const q = scr(fo.x, B - 170); s.fx.puff(q.x, q.y, P.snowLit, 18); });
    s.time.delayedCall(1500, () => { say(dir !== R.fall ? 'land.wrong' : 'land.' + z); kid.cheer(); });
    s.time.delayedCall(s.fast ? 2200 : 3400, rings);
  };

  // ── 4. count the rings, maybe find something
  const rings = () => {
    ph = 'rings'; const years = Math.round(tree.hm * 6), c = box(s.add.container(W / 2, H * 0.4)).setDepth(2060).setScale(0.2), txt = s.add.text(0, -172, '', { fontFamily: FONT_UI, fontSize: '40px', fontStyle: 'bold', color: '#fff4e2', stroke: '#1d2333', strokeThickness: 8 }).setOrigin(0.5), sweep = s.add.graphics(); s.talk.hush(); let done = false;
    c.add([s.add.circle(0, 0, 146, 0x1d2333, 0.5), s.add.image(0, 0, rc).setScale(1), sweep, txt]); s.tweens.add({ targets: c, scale: 1, duration: 320, ease: 'Back.easeOut' }); s.hint('');
    const st = { n: 0 }; let last = 0; s.tweens.add({ targets: st, n: years, duration: s.fast ? 300 : 1100, delay: 250, onUpdate: () => { const n = Math.floor(st.n); if (n !== last) { last = n; s.snd('tick', 0.5, 0.8 + n * 0.04); txt.setText(s.tr('years', { n })); } sweep.clear().lineStyle(5, 0xffe2a0, 0.95).strokeCircle(0, 0, (st.n / (years + 0.6)) * 130); }, onComplete: () => {
      if (R.find) { const g = s.add.text(30, -24, { knife: '🔪', coin: '🪙', arrow: '🏹', heart: '💛' }[R.find] ?? '✨', { fontSize: '74px' }).setOrigin(0.5).setScale(0.1); c.add(g); s.tweens.add({ targets: g, scale: 1, angle: 360, duration: 500, ease: 'Back.easeOut' }); s.fx.sparkle(W / 2 + 30, H * 0.4 - 24, 0xffd98a, 16); s.snd('magic', 0.7); say('find.' + R.find); }
      else say('age');
      s.time.delayedCall(R.find ? 3400 : s.fast ? 500 : 1500, end); } });
    const end = () => { if (done) return; done = true; s.tweens.add({ targets: c, scale: 0, duration: 220, ease: 'Back.easeIn', onComplete: () => c.destroy() }); tie(); };
    ringSkip = () => { if (last >= years) end(); };
  };
  let ringSkip = () => {};

  // ── 5. rope: circle with the finger, boughs fold in
  const rope = s.add.graphics().setDepth(90), sled = s.add.image(0, 0, sledTex(s, P)).setOrigin(0.5, 1).setDepth(54).setVisible(false); adopt();
  const tie = () => {
    ph = 'tie'; s.talk.hush(); const mx = TX + dir * (L * 0.5 + 10); look(mx, B - H * 0.13, 1.36, 600); s.hint('h.tie'); s.snd('ft.slide', 0.9); sled.setVisible(true).setPosition(mx + dir * 420, B + 44).setFlipX(dir > 0).setScale(0.86); sled.setDepth(100); main.sort('depth'); s.tweens.add({ targets: sled, x: mx, duration: 520, ease: 'Cubic.easeOut', onComplete: () => { sled.setDepth(54); main.sort('depth'); s.tweens.add({ targets: cone, y: CUT + 4, duration: 220, ease: 'Back.easeOut' }); s.snd('thud', 0.6); } });
    s.tweens.add({ targets: kid, x: mx - dir * 150, duration: 700 }); s.tweens.add({ targets: fo, x: mx + dir * 190, y: B + 66, duration: 800 });
  };
  const TURNS = s.fast ? 1 : 3;
  const drawRope = () => {
    rope.clear(); const n = Math.min(9, Math.floor((swirl / TURNS) * 9)), k = Math.min(1, swirl / TURNS); crown.scaleX = 1 - k * 0.42;
    for (let i = 0; i < n; i++) { const u = 0.24 + i * 0.075, x = TX + dir * (hinge ? 0 : 0) + dir * L * u, hw = L * tree.spread * (1 - u) * 0.98 * crown.scaleX + 7, y = cone.y - 2 + (i % 2) * 2; rope.fillStyle(0xe2c08a, 1); for (let j = -5; j <= 5; j++) rope.fillEllipse(x - dir * Math.cos((j / 5) * 1.5) * 7, y + (j / 5.4) * hw, 6.5, hw / 5.2 + 1.5); }
  };
  const tied = () => { ph = 'way'; s.hint(''); s.snd('ft.creak', 0.4, 1.6); s.snd('success', 0.5); fo.nod(); say('tied', undefined, 2600); s.time.delayedCall(s.fast ? 100 : 1700, () => { s.talk.hush(); ways(); }); };
  const ways = () => {
    const mk = (k: 'steep' | 'long', y: number) => {
      const c = box(s.add.container(W / 2, y + 30)).setDepth(2060).setAlpha(0), g = s.add.graphics(), w = 610, h = 176; g.fillStyle(0x10162c, 0.35).fillRoundedRect(-w / 2 + 4, -h / 2 + 7, w, h, 16).fillStyle(0xf6e8c9, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 16).lineStyle(2, 0xc9a874, 0.8).strokeRoundedRect(-w / 2 + 8, -h / 2 + 8, w - 16, h - 16, 9);
      const m = s.add.graphics({ x: -206, y: 6 }); m.lineStyle(9, k === 'steep' ? 0xc8433e : 0x3f7a4e, 1).beginPath(); for (let i = 0; i <= 26; i++) { const q = i / 26, x = -66 + q * 132, yy = k === 'steep' ? -52 + 96 * Phaser.Math.Easing.Sine.InOut(q) - Math.max(0, Math.sin(q * 19)) * 12 : -22 + 44 * q + Math.sin(q * 13) * 14; if (i) m.lineTo(x, yy); else m.moveTo(x, yy); } m.strokePath().fillStyle(0x46304a, 1).fillTriangle(58, 26, 84, 26, 71, 8).fillRect(62, 26, 18, 18);
      c.add([g, m, s.add.text(-112, -34, s.tr('way.' + k), { fontFamily: FONT_UI, fontSize: '38px', fontStyle: 'bold', color: '#46304a' }).setOrigin(0, 0.5), s.add.text(-112, 28, s.tr('way.' + k + '2'), { fontFamily: FONT_UI, fontSize: '26px', fontStyle: 'bold', color: '#7a5a4a', wordWrap: { width: 390 } }).setOrigin(0, 0.5)]).setSize(w, h).setInteractive({ useHandCursor: true });
      c.on('pointerdown', () => c.setScale(0.97)).on('pointerup', () => { if (ended) return; ended = true; R.way = k; s.snd('paper', 0.6); s.snd('tap'); s.tweens.add({ targets: c, scale: 1.05, duration: 130, yoyo: true }); s.time.delayedCall(260, () => s.go('haul')); }); s.tweens.add({ targets: c, alpha: 1, y, duration: 300, delay: k === 'long' ? 110 : 0, ease: 'Back.easeOut' });
    };
    mk('steep', H * 0.33); mk('long', H * 0.33 + 196);
  };

  // ── touch
  let px = 0, py = 0, dn = false;
  s.input.on('pointerdown', (q: Phaser.Input.Pointer, over: unknown[]) => {
    if (over.length) return; px = q.x; py = q.y; dn = true; lastA = null; const w = (q.x - world.x) / world.scaleX;
    if (ph === 'pick') chop(chopN ? dir : w < TX ? -1 : 1); else if (ph === 'wedge') hammer(); else if (ph === 'rings') ringSkip(); else if (blind) { const f = scr(fo.x, fo.y - 160); if (Math.abs(q.x - f.x) < 150 && Math.abs(q.y - f.y) < 260) unblind(); }
  });
  s.input.on('pointerup', () => { dn = false; });
  s.input.on('pointermove', (q: Phaser.Input.Pointer) => {
    if (!q.isDown || !dn) return; const dx = q.x - px, dy = q.y - py; px = q.x; py = q.y;
    if (ph === 'saw') {
      if (blind) { const f = scr(fo.x, fo.y - 160); if (Math.abs(q.x - f.x) < 130 && Math.abs(q.y - f.y) < 220) unblind(); }
      if (mine) { if (dx < 0) { pull -= dx; push = Math.max(0, push + dx); } else { push += dx; if (push > 105 && pull < 30) jam('nopush'); } }
      else if (dx < 0) { if (S > 0.35) t += Th * 0.12; else against -= dx; if (against > 95) jam('myturn'); }
    } else if (ph === 'rock') { const k = dx * dir * 0.05 * (R.lean === -dir ? 0.8 : 1); vth = Phaser.Math.Clamp(vth + k, -24, 24); if (Math.abs(dx) > 9 && Math.random() < 0.12) s.snd('ft.creak', 0.35, 0.8 + Math.abs(theta) * 0.05); }
    else if (ph === 'tie') { const c = scr(TX + dir * L * 0.5, cone.y), a = Math.atan2(q.y - c.y, q.x - c.x); if (lastA !== null) { let d = a - lastA; if (d > Math.PI) d -= 6.283; if (d < -Math.PI) d += 6.283; if (Math.abs(d) < 1.2) { const was = Math.floor(swirl * 3); swirl += Math.abs(d) / 6.283; if (Math.floor(swirl * 3) !== was) { s.snd('ft.creak', 0.25, 1.5 + swirl * 0.2); s.snd('ft.slide', 0.5, 1.3); buzz(12); } drawRope(); if (swirl >= TURNS) tied(); } } lastA = a; }
    void dy;
  });

  s.tick((dt) => {
    view.dv += (-view.dip * 190 - view.dv * 15) * dt; view.dip += view.dv * dt; place();
    const want = ph === 'jam' ? 1 : Math.min(0.75, (against + push * 0.6) / 95); if (ph === 'jam' && t < 0.35) bend += (want - bend) * dt * 16; else { bendV += ((ph === 'saw' ? want : 0) - bend) * 420 * dt - bendV * 9 * dt; bend += bendV * dt; }
    against = Math.max(0, against - 55 * dt); push = Math.max(0, push - 45 * dt);
    if (ph === 'saw') {
      t += dt; const was = S;
      if (blind) { S += (0.2 + Math.sin(s.time.now / 60) * 0.05 - S) * dt * 5; guide.setAlpha(0); t = 0; mine = true; pull = 0; first = true; }
      else if (mine) {
        const target = 0.95 - 1.9 * Math.min(1, pull / 135), v = Phaser.Math.Clamp((target - S) * 16, -7.5, 0); S += v * dt; if (!sang && pull > 24) { sang = true; stroke(true); }
        idle = pull > 5 ? 0 : idle + dt; if (idle > 2.8) { idle = 0; say('pull2'); s.hint('h.pull'); } if (S < -0.86) endMine();
      } else { const k = Math.min(1, t / Th), slow = 1 - Math.min(0.8, against / 110); t -= dt * (1 - slow); S = -0.95 + 1.9 * Phaser.Math.Easing.Sine.InOut(k); if (k >= 1) { mine = true; t = 0; pull = 0; push = 0; sang = false; against = 0; idle = 0; } }
      const v = (S - was) / dt; if (Math.abs(v) > 0.3) bite(v, (Math.abs(S - was) / 1.9) * (1 / need) * (mine ? (combo ? 0.62 : 0.42) : 0.38) * (combo >= 8 ? 1.3 : 1));
      if (Math.floor(D * 60) !== Math.floor((D - 0.002) * 60)) drawRing();
      const g = scr(handle(-1).x, CUT); guide.setPosition(g.x - 20 + Math.sin(s.time.now / 110) * 14 - pull * 0.3, g.y + 118).setAlpha(R.strokes < 5 && mine && !blind ? 0.95 : Math.max(0, guide.alpha - dt * 6));
      // the tree answers
      if (!evs.bd && evs.bird && D > 0.12) { evs.bd = true; pecker.setVisible(true).setPosition(TX + 200, CUT - 260); s.tweens.add({ targets: pecker, x: TX - r0 - 6, y: CUT - 62, duration: 800, ease: 'Sine.easeOut', onComplete: () => { pecker.setAngle(-10); say('pecker'); } }); }
      if (!evs.sn && evs.snow && D > 0.3 && mine) lump();
      if (!evs.wd && R.lean === -dir && D > 0.46 && mine && !blind) wedge();
      if (!evs.c1 && D > 0.62) { evs.c1 = true; tilt += 1.1; s.snd('ft.creak', 0.9); buzz(30); say('creak1'); look(TX + 4, CUT - H * 0.08, 1.7, 900); }
      if (!evs.c2 && D > 0.83) { evs.c2 = true; tilt += 1.6; s.snd('ft.creak', 1, 0.8); s.snd('ft.crack', 0.4, 1.3); buzz([20, 40, 40]); say('creak2'); look(TX + dir * 10, CUT - H * 0.1, 1.58, 900); const q = scr(TX, CUT - 180); s.fx.puff(q.x, q.y, P.snowLit, 20); s.fx.puff(q.x + 60, q.y - 30, P.snowLit, 16); }
      if (D >= 1) crack();
    } else if (ph === 'jam') { t += dt; if (t > 0.95 || (t > 0.5 && !dn)) { ph = 'saw'; mine = true; t = 0; pull = 0; push = 0; against = 0; first = true; sang = false; S += 0; s.hint(R.strokes < 4 ? 'h.pull' : ''); } }
    else if (ph === 'rock') {
      tRock += dt; const w2 = 9.6, tc = 9; vth += (-w2 * theta * (1 - (theta / tc) * (theta / tc)) - vth * 0.35 + (tRock > 8 ? 14 : 2.2)) * dt; const was = theta; theta += vth * dt; if (Math.sign(was) !== Math.sign(theta) || (Math.abs(vth) < 1 && Math.abs(theta) > 3)) if (Math.random() < 0.3) s.snd('ft.creak', 0.5, 0.75 + Math.random() * 0.3);
      kid.angle = dir * theta * 0.8; fo.angle = dir * theta * 0.8; kidArms(kid, dir > 0 ? -75 : 75, dir > 0 ? -80 : 80); fo.armL.angle = fo.armR.angle = -76;
      if (theta > tc) fall(); else if (theta < -tc) { dir = -dir as -1 | 1; setHinge(dir); theta = tc; vth = -vth; fall(); }
    } else if (ph === 'fall') {
      vth += (230 * Math.sin(Math.min(90, theta) * D2R) + 6) * dt; vth -= vth * 0.12 * dt; theta += vth * dt; kid.angle = fo.angle = 0;
      if (theta > 87) { theta = 87; land(); s.tweens.add({ targets: { a: 0 }, a: 1, duration: 420, onUpdate: (tw) => { ang = dir * (87 - Math.sin(tw.progress * Math.PI) * 5 * (1 - tw.progress)); cone.angle = ang; } }); }
    }
    if (ph === 'saw' || ph === 'jam' || ph === 'wedge') cone.angle += (lean0 * (1 - D * 0.6) + dir * tilt + Math.sin(s.time.now / 33) * Math.min(0.22, D * 0.2) * (Math.abs(bendV) > 0.1 || !mine ? 1 : 0.4) - cone.angle) * Math.min(1, dt * 7);
    else if (ph === 'rock' || ph === 'fall') { ang = dir * theta; cone.angle = ang; } else if (ph === 'pick') cone.angle += (lean0 + Math.sin(s.time.now / 900) * 0.4 - cone.angle) * dt * 3;
    grips(); drawSaw(); if (ph === 'tie' || ph === 'way') { const f = scr(0, 0); void f; }
  });
  void glassButton; void bank;

  startPick();
  s.expose({ stage: 'saw', H, get ph() { return ph; }, get S() { return S; }, get mine() { return mine; }, get D() { return D; }, get combo() { return combo; }, get good() { return R.good; }, get strokes() { return R.strokes; }, get theta() { return theta; }, get vth() { return vth; }, get dir() { return dir; }, get blind() { return blind; }, get said() { return s.talk.last; }, get Th() { return Th; }, zones: R.zones, lean: R.lean, wayY: { steep: H * 0.33, long: H * 0.33 + 196 },
    get pos() { return { fo: scr(fo.x, fo.y - 160), saw: scr(TX, CUT), tree: scr(TX + dir * L * 0.5, cone.y) }; }, sawTo: (v: number) => { D = v; } });
}
