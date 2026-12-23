import Phaser from 'phaser';
import { applyCinematicLook } from '../../core/look';
import { FONT_UI, H, W } from '../../core/style';
import { pill } from '../../core/ui';
import { addForest, addHare, blob, bough, bury, canvas, gnarl, lightKid, mix, paintBush, paintHut, paintTree, rgba, rng, snowLoad, warmLight, hutLights, type Hare } from '../../forest';
import { createKid } from '../../kid';
import { addTex, bake, birdTex, buzz, coneTex, createForester, kidArms, kidLegs, mooseTex, pieTex, sledTex } from './art';
import type ForestTreeScene from './Scene';
import { paintSpec } from './trees';

type Img = Phaser.GameObjects.Image;
interface Thing { x: number; kind: 'snag' | 'gap' | 'bump' | 'moose' | 'hare'; o?: Phaser.GameObjects.Image | Hare; done: boolean; warned: boolean; t: number }

/** STAGE 3 — the road home, one thumb: hold = pull / let it run, let go = dig the heels in. Hills give speed, bad landings and low snags cost boughs, ditches want a run-up. */
export function buildHaul(s: ForestTreeScene): void {
  const R = s.run, steep = R.way === 'steep', r = R.r, SX = 218, SY = Math.round(H * 0.66), L = Math.min(400, 150 + R.tree.hm * 82);

  // ── the road: smooth pieces [length, drop]
  const seg: { x: number; y: number; l: number; d: number }[] = [], things: Thing[] = [], cones: { x: number; h: number; o?: Img; got: boolean }[] = []; let ex = 0, ey = 0;
  const go = (l: number, d: number) => { seg.push({ x: ex, y: ey, l, d }); ex += l; ey += d; }, thing = (kind: Thing['kind'], x: number) => things.push({ x, kind, done: false, warned: false, t: 0 });
  const line = (x: number, n: number, h: number, arc = 0) => { for (let i = 0; i < n; i++) cones.push({ x: x + i * 62, h: h + Math.sin((Math.PI * i) / Math.max(1, n - 1)) * arc, got: false }); };
  const M = {
    flat: () => { line(ex + 60, 5, 46); go(340, 12); }, hill: () => { line(ex + 190, 4, 50); go(640, 225); go(140, 8); }, big: () => { go(240, 40); line(ex + 180, 5, 50); go(820, 370); go(200, -14); },
    waves: () => { for (let i = 0; i < 3; i++) { go(170, -34); if (i === 1) line(ex - 20, 4, 135, 60); go(230, 82); } go(120, 0); }, bump: () => { go(330, 70); thing('bump', ex + 90); go(100, -40); line(ex + 30, 3, 185, 40); go(130, 62); go(240, 20); },
    gap: () => { go(420, 150); thing('gap', ex + 120); go(130, -46); line(ex + 20, 4, 120, 60); go(26, 104); go(130, 0); go(70, -78); go(260, 26); }, climb: () => { go(420, -120); line(ex + 20, 3, 46); go(160, 4); },
    snag: () => { line(ex + 10, 3, 46); go(260, 34); thing('snag', ex + 120); go(280, 14); line(ex, 3, 48); go(160, 4); }, moose: () => { go(260, 8); thing('moose', ex + 260); go(560, 10); }, hare: () => { thing('hare', ex + 160); go(330, 6); },
  };
  const shuffle = <T,>(a: T[]) => a.map((v) => [r(), v] as const).sort((a, b) => a[0] - b[0]).map((v) => v[1]);
  const plan: (keyof typeof M)[] = s.fast ? (steep ? ['hill', 'gap'] : ['snag', 'moose', 'hill']) : steep ? ['hill', ...shuffle<keyof typeof M>(['waves', 'gap', 'snag', 'big', 'bump']), 'big', ...shuffle<keyof typeof M>(R.level > 1 ? ['waves', 'gap', 'snag'] : ['waves', 'gap'])] : ['flat', 'hill', ...shuffle<keyof typeof M>(['snag', 'moose', 'climb', 'waves', 'bump', 'flat']), 'hill', 'flat', ...shuffle<keyof typeof M>(R.level > 1 ? ['snag', 'climb', 'gap', 'bump'] : ['snag', 'climb', 'waves']), 'flat', 'hill'];
  if (s.rare || r() < 0.18) plan.splice(plan.length - 1, 0, 'hare');
  go(420, 10); plan.forEach((k) => M[k]()); go(420, 40); const END = ex; go(1400, 0); R.coneMax = cones.length;
  let si = 0; const yAt = (x: number) => { while (si < seg.length - 1 && x > seg[si].x + seg[si].l) si++; while (si > 0 && x < seg[si].x) si--; const q = seg[si], k = Phaser.Math.Clamp((x - q.x) / q.l, 0, 1); return q.y + q.d * k * k * (3 - 2 * k); }, slope = (x: number) => (yAt(x + 4) - yAt(x - 4)) / 8;

  // ── far world
  const F = addForest(s, { id: 'foresttree', seed: steep ? 51 : 64, width: 1500, ground: Math.round(H * 0.5), density: 1.2, orb: { x: 0.72, y: 0.17 }, frame: false }), P = F.P, cam = s.cameras.main;
  // ── snow of the road: one painted strip cut into thin columns
  const TW = 1024, TH = 900, CW = 4, N = Math.ceil(W / CW) + 2, [sc, c] = canvas(TW, TH), rr = rng(9), wrap = (fn: (dx: number) => void) => { for (const dx of [-TW, 0, TW]) fn(dx); };
  { const g = c.createLinearGradient(0, 8, 0, TH); g.addColorStop(0, rgba(mix(P.snow, P.snowLit, 0.55))); g.addColorStop(0.05, rgba(P.snow)); g.addColorStop(0.22, rgba(mix(P.snow, P.snowShade, 0.55))); g.addColorStop(0.6, rgba(mix(P.snowShade, P.snowDeep, 0.6))); g.addColorStop(1, rgba(P.snowDeep)); c.fillStyle = g; c.fillRect(0, 10, TW, TH);
    for (let i = 0; i < 900; i++) { const y = 26 + Math.pow(rr(), 1.4) * (TH - 40), x = rr() * TW, w = 30 + rr() * 90, k = y / TH; c.fillStyle = rgba(rr() < 0.5 ? mix(P.snowLit, P.snowShade, Math.min(1, k * 1.9)) : mix(P.snowShade, P.snowDeep, Math.min(1, k * 1.5)), 0.13); wrap((dx) => blob(c, x + dx, y, w, 5 + rr() * 9)); }
    for (let i = 0; i < 40; i++) { const y = 50 + rr() * 500, x = rr() * TW, w = 50 + rr() * 100; c.fillStyle = rgba(P.snowLit, 0.34 * (1 - y / 700)); wrap((dx) => blob(c, x + dx, y, w, 1.8)); }
    c.fillStyle = rgba(P.snowDeep, 0.42); c.fillRect(0, 21, TW, 4); c.fillStyle = rgba(P.snowDeep, 0.3); c.fillRect(0, 31, TW, 3); c.fillStyle = rgba(P.snowLit, 0.9); c.fillRect(0, 10, TW, 5); }
  const stripKey = addTex(s, 'strip', sc), st = s.textures.get(stripKey); for (let i = 0; i < TW / CW; i++) st.add(i, 0, i * CW, 0, CW, TH);
  const cols = Array.from({ length: N }, () => s.add.image(0, 0, stripKey, 0).setOrigin(0, 10 / TH).setScrollFactor(0).setDepth(20));
  // ── roadside: a few painted trees, reused all the way
  const kinds = [paintTree('spruce', P, { h: 620, seed: 71, spread: 0.2 }), paintTree('spruce', P, { h: 480, seed: 74, spread: 0.24 }), paintTree('birch', P, { h: 600, seed: 73 })].map((t, i) => ({ key: addTex(s, `way${i}`, t.img), ox: t.cx / t.img.width, oy: t.base / t.img.height })), bush = [paintBush('sapling', P, 4, 84), paintBush('grass', P, 6, 100), paintBush('bush', P, 3, 96)].map((t, i) => ({ key: addTex(s, `bush${i}`, t.img), ox: t.cx / t.img.width, oy: t.base / t.img.height }));
  const back = Array.from({ length: 5 }, () => s.add.image(0, 0, kinds[0].key).setScrollFactor(0).setDepth(10)), front = Array.from({ length: 3 }, () => s.add.image(0, 0, bush[0].key).setScrollFactor(0).setDepth(150));
  const crest = s.add.graphics().setDepth(21).setScrollFactor(0);
  const h01 = (n: number, k: number) => { const v = Math.sin(n * 127.1 + k * 311.7) * 43758.5; return v - Math.floor(v); };

  // ── the load
  const paint = paintSpec(R.tree, P, { px: L, trunk: 26, stem: 0.06, dust: 0.6, lost: (1 - R.cond) * 0.9 }), TY = -58, rig = s.add.container(SX, SY).setDepth(60).setScrollFactor(0).setBlendMode(Phaser.BlendModes.NORMAL), tree = s.add.image(L * 0.4, TY, addTex(s, 'load', paint.bare)).setOrigin(paint.cx / paint.bare.width, paint.base / paint.bare.height).setAngle(-90).setScale(0.82, 1), ropeG = s.add.graphics();
  const sled = s.add.image(4, 6, sledTex(s, P)).setOrigin(0.5, 1).setScale(0.9); rig.add([sled, tree, ropeG]);
  for (let i = 0; i < 6; i++) { const u = 0.16 + i * 0.1, x = L * 0.4 - L * u, hw = L * R.tree.spread * (1 - u) * 0.74 + 8; ropeG.fillStyle(0xe2c08a, 1); for (let j = -5; j <= 5; j++) ropeG.fillEllipse(x + Math.cos((j / 5) * 1.5) * 6, TY + (j / 5.4) * hw, 6, hw / 5.2 + 1.5); }
  const kid = createKid(s, 0, 0, { scale: 0.44 }).setDepth(55).setScrollFactor(0), kl = lightKid(s, P, kid); void kl; s.children.list.filter((o) => (o as Img).texture?.key === 'glow' && (o as Img).depth === 54).forEach((o) => (o as Img).setVisible(false));
  const fo = createForester(s, P, 0, 0, 0.47).setDepth(54).setScrollFactor(0); const lead = s.add.graphics().setDepth(58).setScrollFactor(0), bird = fo.bird; void birdTex;
  const twig = bake(s, 'twig', 60, 34, (q) => { q.lineCap = 'round'; bough(q, rng(3), P, 4, 14, 52, 18, 15, 0.5, 0.8, 0.6); }, 1.3);
  const bits = s.add.particles(0, 0, twig, { speedX: { min: -260, max: 60 }, speedY: { min: -420, max: -140 }, gravityY: 760, rotate: { start: 0, end: 400 }, lifespan: 1300, scale: { min: 0.5, max: 1 }, alpha: { start: 1, end: 0.2 }, emitting: false }).setDepth(90).setScrollFactor(0);
  const powder = s.add.particles(0, 0, 'bokeh', { speedX: { min: -230, max: -60 }, speedY: { min: -120, max: -10 }, gravityY: 170, lifespan: { min: 400, max: 900 }, scale: { start: 0.3, end: 1.3 }, alpha: { start: 0.8, end: 0 }, tint: P.snowLit, emitting: false }).setDepth(88).setScrollFactor(0);
  // ── things on the way
  const snagKey = (() => { const [cv, q] = canvas(420, 460); gnarl(q, rng(12), P, 330, 440, -1.75, 210, 30, 2, 0.9, 0.3); gnarl(q, rng(5), P, 318, 300, -2.95, 190, 17, 2, 0.9, 0.3); gnarl(q, rng(7), P, 300, 330, 2.95, 150, 10, 2, 0.7, 0.4); bury(q, P, 330, 440, 110); return addTex(s, 'snag', cv); })();
  for (const t of things) { if (t.kind === 'snag') t.o = s.add.image(0, 0, snagKey).setOrigin(330 / 420, 440 / 460).setScrollFactor(0).setDepth(95).setScale(0.86).setVisible(false); else if (t.kind === 'moose') t.o = s.add.image(0, 0, mooseTex(s, P)).setOrigin(0.5, 0.97).setScale(0.86 / 1.3 * 1.05).setFlipX(true).setScrollFactor(0).setDepth(62).setTint(mix(0xffffff, P.sprite, 0.5)).setVisible(false); else if (t.kind === 'hare') t.o = addHare(s, P, -900, 0, 0.8, 63).setScrollFactor(0).disableInteractive(); }
  const pool = Array.from({ length: 12 }, () => s.add.image(-99, 0, coneTex(s)).setScale(0.5).setScrollFactor(0).setDepth(96).setVisible(false));
  // the hut at the end of the road
  const [hv, hc] = canvas(640, 520); paintHut(hc, P, 320, 470, 1.25); for (const l of hutLights(320, 470, 1.25)) warmLight(hc, { ...l, power: P.warmth }, 0.72); snowLoad(hc, rng(4), P, [[120, 486], [320, 492], [520, 486]], () => 30, 1, 0.1); const hut = s.add.image(0, 0, addTex(s, 'hut', hv)).setOrigin(0.5, 470 / 520).setScrollFactor(0).setDepth(12);
  applyCinematicLook(s, { phase: P.phase, grain: 0.1, vignette: 1.1 });

  // ── HUD
  const top = s.ui.top + 38, condP = pill(s, s.ui.right - 82, top, '', undefined, { width: 164, icon: '🌲' }), coneP = pill(s, s.ui.right - 226, top, '0', undefined, { width: 112 }); coneP.add(s.add.image(-28, 0, coneTex(s)).setScale(0.36)); (coneP.list[1] as Phaser.GameObjects.Text).setX(18);
  const pieB = s.add.container(s.ui.left + 176, top).setDepth(2000).setBlendMode(Phaser.BlendModes.NORMAL), pieG = s.add.graphics(); pieB.add([s.add.graphics().fillStyle(0x1d2333, 0.55).fillRoundedRect(-66, -38, 176, 76, 38), s.add.image(-26, -2, pieTex(s)).setScale(0.46), pieG]);
  const steam = s.add.particles(pieB.x - 26, top - 16, 'bokeh', { speedY: { min: -26, max: -14 }, speedX: { min: -5, max: 5 }, scale: { start: 0.12, end: 0.5 }, alpha: { start: 0.6, end: 0 }, lifespan: 1300, frequency: 240 }).setDepth(2001).setScrollFactor(0);
  const sign = s.add.text(W - 24, 0, '', { fontFamily: FONT_UI, fontSize: '40px', fontStyle: 'bold', color: '#ffd98c', stroke: '#1d2333', strokeThickness: 10 }).setOrigin(1, 0.5).setDepth(2005).setAlpha(0);
  const say = (k: string, ms = 0) => s.talk.say(s.tr(k), Math.max(150, fo.x), Math.max(s.ui.top + 280, fo.y - 215), ms);
  const pop = (t: string, col: number) => s.fx.floatText(SX + 250, SY - 120, t, col);
  // floatText lives in the world: pin it
  s.events.on(Phaser.Scenes.Events.ADDED_TO_SCENE, pin); s.events.once('shutdown', () => s.events.off(Phaser.Scenes.Events.ADDED_TO_SCENE, pin));
  function pin(o: Phaser.GameObjects.GameObject) { (o as Img).setScrollFactor?.(0); }

  // ── motion
  let x = 120, y = yAt(120), vx = 0, vy = 0, air = false, airT = 0, hold = false, pitch = 0, pv = 0, wob = 0, wv = 0, camY = y, ride = 1, tm = 0, slideT = 0, hareOn: Hare | undefined, over = false, flew = false, lastSay = -9, gapAir = false, topV = 0, hint = true, bounce = 0, bv = 0;
  const lose = (a: number) => { if (over) return; R.cond = Math.max(0.35, R.cond - a); bits.explode(5 + Math.round(a * 90), SX - 130, SY - 60); s.snd('ft.snap', 0.9); s.snd('ft.snap', 0.5, 0.7); buzz([30, 20, 40]); pop(s.tr('lost', { n: Math.round(a * 100) }), 0xffb09a); condP.setLabel(`${Math.round(R.cond * 100)}%`); s.fx.pop(condP); };
  const chat = (k: string) => { if (tm - lastSay > 2.4) { lastSay = tm; say(k); } };
  condP.setLabel(`${Math.round(R.cond * 100)}%`); s.hint('h.ride'); s.time.delayedCall(500, () => say(steep ? 'ride0' : 'ride1'));
  s.input.on('pointerdown', (_: unknown, o: unknown[]) => { if (!o.length) { hold = true; if (hint) { hint = false; s.time.delayedCall(2600, () => s.hint('')); } } }); s.input.on('pointerup', () => { hold = false; });
  const scY = (yy: number) => yy - camY + SY;

  const step = (dt: number) => {
    const sl = slope(x), a = Math.atan(sl), v = vx / Math.cos(a);
    if (!air) {
      let f = 660 * Math.sin(a) - v * (hold ? 0.2 : 0.45); if (hold) f += v < 190 ? 350 : v < 330 ? 120 : 0; else if (v > 0) f -= 430; if (over) f = v > 60 ? -420 : 60;
      const nv = Phaser.Math.Clamp(v + f * dt, 0, 660), was = y; vx = nv * Math.cos(a); vy = sl * vx; x += vx * dt; const by = was + vy * dt + 575 * dt * dt, gy = yAt(x); if (gy > by + 0.7 && nv > 235) { air = true; airT = 0; y = by; flew = false; gapAir = things.some((t) => t.kind === 'gap' && Math.abs(t.x - x) < 130); } else y = gy;
    } else {
      airT += dt; vy += 1150 * dt; x += vx * dt; y += vy * dt; if (!flew && airT > 0.32) { flew = true; chat('fly'); s.snd('whoosh', 0.5, 0.8); } const gy = yAt(x);
      if (y >= gy) { y = gy; air = false; const s2 = slope(x), a2 = Math.atan(s2), hit = (vy - s2 * vx) * Math.cos(a2), along = Math.max(60, vx * Math.cos(a2) + vy * Math.sin(a2)); vx = Math.min(640, along) * Math.cos(a2); wv += hit * 0.5; bv += hit * 0.6; powder.explode(Math.min(26, 6 + hit * 0.05), SX, SY); powder.explode(8, SX + 90, SY);
        if (hit > 330) { lose(Phaser.Math.Clamp((hit - 330) / 2600, 0.02, 0.09)); s.snd('ft.boom', 0.4, 1.4); chat('ouch'); vx *= 0.8; } else { s.snd('thud', 0.5); if (airT > 0.42) { pop(gapAir ? s.tr('over') : s.tr('soft'), 0xffe2a0); s.snd('ding', 0.4); buzz(15); vx += 30; } } gapAir = false; }
    }
  };
  s.tick((dt) => {
    tm += dt; const v0 = vx; for (let i = 0; i < 3; i++) step(dt / 3); topV = Math.max(topV, vx);
    R.pie = Phaser.Math.Clamp(1 - Math.max(0, tm - 8) / 55, 0.05, 1); steam.setAlpha(R.pie);
    // things
    for (const t of things) {
      const d = t.x - x; if (!t.warned && d < 1000) { t.warned = true; if (t.kind !== 'hare') { sign.setText(t.kind === 'gap' ? `${s.tr('speed')} ⟶` : `! ${s.tr('slowly')}`).setColor(t.kind === 'gap' ? '#a8f0b4' : '#ffc08a').setY(SY - 230).setAlpha(1).setX(W + 200); s.tweens.killTweensOf(sign); s.tweens.add({ targets: sign, x: W - 24, duration: 240, ease: 'Back.easeOut' }); s.tweens.add({ targets: sign, alpha: 0, delay: 1700, duration: 300 }); s.snd('tick', 0.5, t.kind === 'gap' ? 1.4 : 0.8); if (t.kind === 'moose') chat('moose'); } }
      const o = t.o, sx = SX + d, vis = sx > -320 && sx < W + 420; if (o && t.kind !== 'moose') { o.setVisible(vis && !(t.kind === 'hare' && t.done)); if (vis) o.setPosition(sx, scY(yAt(t.x)) + 6); }
      if (t.kind === 'snag' && !t.done && d < 60) { t.done = true; if (vx > 300) { lose(0.05 + (vx - 300) / 6000); vx *= 0.66; chat('snagged'); s.tweens.add({ targets: o, angle: { from: 9, to: 0 }, duration: 700, ease: 'Elastic.easeOut' }); powder.explode(14, SX + 40, SY - 130); } else { chat('snagok'); s.snd('ft.slide', 0.6, 1.3); s.snd('ding', 0.35); powder.explode(6, SX + 40, SY - 130); } }
      if (t.kind === 'gap' && !t.done && d < -190) { t.done = true; if (!air && vx < 260) { chat('splash'); s.snd('splat', 0.6); } }
      if (t.kind === 'moose' && o) {
        const wx = t.x + t.t * t.t * 60; o.setVisible(SX + wx - x < W + 420 && t.t < 3.4); o.setPosition(SX + wx - x, scY(yAt(wx)) + 8 - Math.abs(Math.sin(t.t * 7)) * 10); (o as Img).setFlipX(!t.done);
        if (!t.done && d < 500 && vx < 70) { if (tm - lastSay > 1 || t.t === 0) { t.done = true; t.t = 0.01; s.snd('ft.moose', 0.9); lastSay = tm; say('moosego'); s.fx.sparkle(SX + 60, SY - 150, 0xffe2a0, 6); } }
        if (!t.done && d < 215) { t.done = true; t.t = 0.01; vx = 0; lose(0.06); s.snd('ft.moose', 1, 1.2); lastSay = tm; say('moosehit'); bv += 160; }
        if (t.done && t.t) { t.t += dt; const lim = wx - 215; if (x > lim && t.t < 2.2) { x = lim; vx = Math.min(vx, 40); y = yAt(x); } }
      }
      if (t.kind === 'hare' && !t.done && d < 60) { if (vx < 330) { t.done = true; R.hare = true; hareOn = t.o as Hare; say('hare'); lastSay = tm; s.snd('pop', 0.6, 1.3); } else { t.done = true; (o as Hare).setVisible(false); s.snd('whoosh', 0.3, 1.5); } }
    }
    if (hareOn) hareOn.setVisible(true).setPosition(SX - L * 0.36, rig.y - 62 - Math.abs(Math.sin(tm * 3)) * 3);
    // cones
    let pi = 0; for (const q of cones) { if (q.got) continue; const sx = SX + q.x - x; if (sx < -60 || sx > W + 60) continue; const gy = scY(yAt(q.x)) - q.h; if (Math.abs(sx - SX - 20) < 80 && gy > rig.y - 155 && gy < rig.y + 10) { q.got = true; R.cones++; coneP.setLabel(String(R.cones)); s.snd('pop', 0.45, 1 + (R.cones % 6) * 0.12); s.fx.sparkle(sx, gy, 0xffd98a, 4); continue; } if (pi < pool.length) pool[pi++].setVisible(true).setPosition(sx, gy + Math.sin(tm * 3 + q.x) * 5).setAngle(Math.sin(tm * 2 + q.x) * 12); } for (; pi < pool.length; pi++) pool[pi].setVisible(false);
    // camera and road
    camY += (yAt(x + 60 + vx * 0.25) * 0.75 + y * 0.25 - camY) * Math.min(1, dt * 7); cam.scrollX = Math.min(760, x * (760 / (END + 400)));
    const x0 = x - SX, k0 = Math.floor(x0 / CW), off = k0 * CW - x0; for (let i = 0; i < N; i++) { const k = k0 + i; cols[i].setPosition(off + i * CW, scY(yAt(k * CW + CW / 2))).setFrame(((k % 256) + 256) % 256, false, false); }
    crest.clear().lineStyle(7, P.snowLit, 1).beginPath(); for (let i = -6; i <= W + 6; i += 6) { const yy = scY(yAt(x0 + i)) + 2; if (i < 0) crest.moveTo(i, yy); else crest.lineTo(i, yy); } crest.strokePath();
    const b0 = Math.floor((x0 - 260) / 270); back.forEach((im, i) => { const n = b0 + i, wx = n * 270 + h01(n, 1) * 150, t = kinds[Math.floor(h01(n, 2) * 3)]; if (im.texture.key !== t.key) im.setTexture(t.key); im.setOrigin(t.ox, t.oy).setPosition(wx - x0, scY(yAt(wx)) + 14).setScale(0.8 + h01(n, 3) * 0.45).setVisible(Math.abs(wx - END - 420) > 330); });
    const f0 = Math.floor((x0 * 1.3 - 100) / 420); front.forEach((im, i) => { const n = f0 + i, t = bush[Math.floor(h01(n, 5) * 3)]; if (im.texture.key !== t.key) im.setTexture(t.key); im.setOrigin(t.ox, t.oy).setPosition(n * 420 + h01(n, 4) * 200 - x0 * 1.3, H * 0.95 + h01(n, 6) * 40).setScale(1.25); });
    hut.setPosition(END + 430 - x0, scY(yAt(END + 430)) + 8);
    // the load: pitch, bounce, wobble
    const want = air ? Phaser.Math.Clamp(Math.atan2(vy, Math.max(120, vx)) * 0.7, -0.5, 0.6) : Math.atan((yAt(x + 90) - yAt(x - 90)) / 180); pv += ((want - pitch) * 210 - pv * 17) * dt; pitch += pv * dt; bv += (-bounce * 330 - bv * 13) * dt; bounce += bv * dt; wv += (-wob * 260 - wv * 8) * dt; wob += wv * dt;
    rig.setPosition(SX, scY(y) + 3 + Math.max(-6, bounce * 0.35)).setRotation(pitch); tree.setAngle(-90 + Phaser.Math.Clamp(wob * 0.12, -7, 7) + Math.sin(tm * 21) * Math.min(1, vx / 500)); ropeG.angle = tree.angle + 90;
    // riders hop on when it runs, hop off to pull
    const wr = over ? 0 : air || vx > 265 || slope(x) > 0.16 ? 1 : 0; ride = Phaser.Math.Clamp(ride + (wr ? 1 : -1) * dt * 2.6, 0, 1); const e = ride * ride * (3 - 2 * ride), hop = Math.sin(Math.PI * ride) * 80, ca = Math.cos(pitch), sa = Math.sin(pitch), at = (dx: number, dy: number) => ({ x: SX + dx * ca - dy * sa, y: rig.y + dx * sa + dy * ca });
    const jig = air ? -14 : Math.sin(tm * 17) * Math.min(3, vx / 150), kr = at(70, -40 + jig), fr = at(-46, -34 + jig * 0.8), kw = { x: SX + 226, y: scY(yAt(x + 226)) + 8 }, fw = { x: Math.max(56, SX - L * 0.5 - 4), y: scY(yAt(x - L * 0.5)) + 14 }, ph = x / 15, mv = Math.min(1, vx / 60);
    kid.setPosition(kw.x + (kr.x - kw.x) * e, kw.y + (kr.y - kw.y) * e - hop - (1 - e) * Math.abs(Math.sin(ph)) * 7 * mv); kid.rotation = pitch * e + (1 - e) * (hold ? 0.16 : -0.1); kidLegs(kid, (1 - e) * Math.sin(ph) * 22 * mv); kidArms(kid, e > 0.5 ? (air ? 150 : 34) : 40, e > 0.5 ? (air ? -150 : -34) : 42); kid.setDepth(e > 0.5 ? 55 : 66);
    fo.setPosition(fw.x + (fr.x - fw.x) * e, fw.y + (fr.y - fw.y) * e - hop * 0.8 - (1 - e) * Math.abs(Math.sin(ph + 1)) * 5 * mv); fo.rotation = pitch * e + (1 - e) * 0.14; const up = air ? 1 : 0, aa = e > 0.5 ? (up ? -160 : -60) : -78; fo.armR.angle += (aa - fo.armR.angle) * Math.min(1, dt * 12); fo.armL.angle += ((e > 0.5 ? (up ? 160 : -30) : -70) - fo.armL.angle) * Math.min(1, dt * 12);
    fo.hat.y += (-36 - (air ? Math.min(46, airT * 110) : 0) - fo.hat.y) * Math.min(1, dt * 10); bird.y += (-128 - (air ? 80 : 0) - bird.y) * Math.min(1, dt * 7);
    lead.clear(); if (e < 0.6) { const b = at(140, -26); lead.lineStyle(5, 0xd9b67e, 1 - e).beginPath().moveTo(b.x, b.y).lineTo((b.x + kid.x - 14) / 2, (b.y + kid.y - 52) / 2 + (hold ? 2 : 22)).lineTo(kid.x - 14, kid.y - 52).strokePath(); }
    // sound and powder
    slideT -= dt; if (!air && vx > 40 && slideT <= 0) { slideT = 0.17; s.snd('ft.slide', Math.min(0.9, 0.15 + vx / 700) * (hold ? 1 : 1.3), (hold ? 0.9 : 0.6) + vx / 900); if (vx > 200 || !hold) powder.explode(hold ? 2 : Math.min(9, 2 + vx / 60), SX - (hold ? 110 : 60), SY + (scY(y) - SY)); if (vx < 200 && hold) s.snd('snowstep', 0.3); }
    pieG.clear().fillStyle(0x0d1226, 0.7).fillRoundedRect(14, -9, 80, 18, 9); const col = Phaser.Display.Color.GetColor(Math.round(127 + 128 * R.pie), Math.round(184 - 46 * R.pie), Math.round(255 - 195 * R.pie)); pieG.fillStyle(col, 1).fillRoundedRect(16, -7, Math.max(14, 76 * R.pie), 14, 7);
    if (!over && x > END) { over = true; s.hint(''); say('homey', 1800); s.snd('bell', 0.6); s.time.delayedCall(1500, () => s.go('yard')); } void v0;
  });
  s.expose({ stage: 'haul', H, way: R.way, get x() { return x; }, END, get v() { return vx; }, get air() { return air; }, get cond() { return R.cond; }, get pie() { return R.pie; }, get cones() { return R.cones; }, coneMax: R.coneMax, get t() { return tm; }, get topV() { return topV; }, get said() { return s.talk.last; }, plan, get next() { const t = things.find((q) => q.kind !== 'hare' && q.x > x - (q.kind === 'gap' ? 190 : 40) && !(q.kind === 'moose' && q.done)); return t ? { kind: t.kind, d: t.x - x } : null; }, get slope() { return slope(x); }, warp: (d: number) => { x = END - d; y = yAt(x); } });
}
