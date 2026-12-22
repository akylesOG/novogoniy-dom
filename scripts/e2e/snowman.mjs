// Scripted play-through of the snowman chore. Run: node scripts/e2e/snowman.mjs [--lang en] [--time 17:00]
// Rolls 3 balls, stacks them, dresses the snowman, Done → Continue → hub (12:00 + 22:00 shots), then re-enters (revisit).
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '15:00');
const P = 'snowman';

const h = await startHarness();
try {
  const g = await h.open('chore:snowman', { time, lang });
  const info = () => g.eval(() => window.__snowman());
  /** Poll the scene state (headless renders slowly, so never rely on fixed sleeps). */
  const until = async (pred, what, timeout = 30000) => {
    const t0 = Date.now();
    for (;;) {
      const s = await info();
      if (pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s).slice(0, 600)}`);
      await g.wait(120);
    }
  };
  const log = (...a) => { if (process.env.DBG) console.log(...a); };
  await g.shot(`${P}-0-start`);

  // 1. ROLL — three balls, zig-zagging across the field until each reaches its size band
  for (let i = 0; i < 3; i++) {
    let s = await until((s) => s.step === 'roll' && s.active === i && s.ball && !s.ball.done && !s.busy, `ball ${i}`);
    let dir = s.ball.cx < 360 ? 1 : -1, n = 0;
    while (s.step === 'roll' && s.active === i && s.ball && s.ball.r < s.band.min + 1) {
      const { cx, cy, r } = s.ball;
      const seg = i === 2 ? 110 : i === 1 ? 200 : 260;
      let tx = cx + dir * seg;
      if (tx < 120 + r || tx > 600 - r) { dir = -dir; tx = cx + dir * seg; }
      const ty = Math.max(s.field.top + 40, Math.min(s.field.bottom - 40, cy + r + (n % 2 ? 50 : -50))) - r;
      const mid = [(cx + tx) / 2, (cy + ty) / 2 + (n % 2 ? 20 : -20)];
      await g.drag([[cx, cy], mid, [tx, ty]], 0, 3);
      n++;
      if (i === 0 && n === 3) await g.shot(`${P}-1-roll`);
      s = await info();
      log('roll', i, s.ball?.r?.toFixed(1), s.step, s.active);
      if (n > 60) throw new Error('rolling never finished');
    }
    if (i === 1) await g.shot(`${P}-1-roll-medium`);
  }

  // 2. STACK — medium onto big, small onto medium (a little off-centre: it slides in)
  let s = await until((s) => s.step === 'stack' && !s.busy, 'stack');
  await g.shot(`${P}-2-stack`);
  for (const i of [1, 2]) {
    s = await until((s) => s.step === 'stack' && !s.busy && s.balls[i - 1], `stack ${i}`);
    const b = s.balls[i], below = s.balls[i - 1];
    const land = { x: below.cx + 14, y: below.cy - (below.r + b.r) * 0.8 };
    await g.drag([[b.cx, b.cy], [(b.cx + land.x) / 2, Math.min(b.cy, land.y) - 60], [land.x, land.y + 24]], 0, 4);
    if (i === 1) { await until((s) => s.balls[1].stacked && !s.busy, 'medium stacked'); await g.shot(`${P}-2-stacked`); }
  }
  s = await until((s) => s.step === 'dress' && s.fig, 'dress');
  await g.wait(400);
  await g.shot(`${P}-3-dress`);

  // 3. DRESS
  const LIFT = 46, LIFT2 = 46 * 0.6;
  const item = (s, k, n = 0) => s.items.filter((x) => x.k === k && !x.placed)[n];
  const put = async (from, to, lift) => {
    await g.drag([[from.x, from.y], [(from.x + to.x) / 2, Math.min(from.y, to.y) - 80], [to.x, to.y + lift]], 0, 3);
    await g.wait(250);
    return info();
  };
  const F = () => s.fig;
  // nose
  s = await put(item(s, 'nose'), { x: F().head.x + F().rs * 0.15, y: F().head.y + F().rs * 0.05 }, LIFT);
  // eyes
  for (const dx of [-0.36, 0.3]) s = await put(s.bowl, { x: F().head.x + F().rs * dx, y: F().head.y - F().rs * 0.3 }, LIFT);
  // smile
  for (const dx of [-0.4, -0.15, 0.12, 0.38]) s = await put(s.bowl, { x: F().head.x + F().rs * dx, y: F().head.y + F().rs * (0.42 - Math.abs(dx) * 0.4) }, LIFT);
  await g.shot(`${P}-3-face`);
  // hat
  s = await put(item(s, 'hat'), { x: F().head.x + 6, y: F().head.y - F().rs * 1.2 }, LIFT2);
  // buttons
  for (const dy of [-0.3, 0.15]) s = await put(s.bowl, { x: F().mid.x, y: F().mid.y + F().rm * dy }, LIFT);
  s = await put(s.bowl, { x: F().big.x - 4, y: F().big.y - F().rb * 0.35 }, LIFT);
  // arms (left raised, right relaxed)
  s = await put(item(s, 'arm', 0), { x: F().mid.x + F().rm + 50, y: F().mid.y + 10 }, LIFT2);
  s = await put(item(s, 'arm', 0), { x: F().mid.x - F().rm - 50, y: F().mid.y - F().rm * 0.6 }, LIFT2);
  // scarf
  s = await put(item(s, 'scarf'), { x: F().head.x + 10, y: F().head.y + F().rs * 0.9 }, LIFT2);
  // mitten on the first arm tip
  if (s.tips.length) s = await put(item(s, 'mitten'), s.tips[0], LIFT);
  // broom beside him
  s = await put(item(s, 'broom'), { x: F().x + F().rb * 1.4, y: F().y - F().rb * 1.4 }, LIFT2);
  log('parts', JSON.stringify(s.parts), JSON.stringify(s.quality));
  // move the nose once (placed items can be moved)
  const nose = s.items.find((x) => x.k === 'nose');
  s = await put(nose, { x: F().head.x - F().rs * 0.1, y: F().head.y + F().rs * 0.08 }, LIFT);
  assert.ok(s.parts.nose === 1 && s.parts.eyes >= 2 && s.parts.hat === 1, `face: ${JSON.stringify(s.parts)}`);
  assert.ok(s.parts.arms === 2 && s.parts.scarf === 1 && s.parts.buttons >= 2, `extras: ${JSON.stringify(s.parts)}`);
  s = await until((s) => s.done, 'done button');
  await g.wait(400);
  await g.shot(`${P}-4-dressed`);
  console.log('sizes', s.sizes.map((r) => r.toFixed(1)).join(' / '), 'off', s.off.map((x) => x.toFixed(1)).join(','), 'quality', JSON.stringify(s.quality));

  // 4. DONE → result card → hub
  await g.tap(s.done.x, s.done.y);
  await g.wait(900);
  await g.shot(`${P}-5-cheer`);
  const H = await g.eval(() => window.__game.scale.height);
  await g.page.waitForFunction(() => JSON.parse(localStorage.getItem('cozy-ny.save') || '{}').chores?.snowman?.timesDone === 1, null, { timeout: 90000 });
  await g.page.waitForFunction(() => {
    const sc = window.__game.scene.getScene('chore:snowman');
    return sc && sc.children.list.some((o) => o.depth === 3001 && o.alpha > 0.95);
  }, null, { timeout: 90000 });
  await g.wait(2200);
  await g.shot(`${P}-6-result`);
  await g.tap(360, H / 2 + 190);
  await g.waitForScene('hub', 180000);
  const save = await g.save();
  assert.equal(save.chores.snowman.timesDone, 1);
  assert.ok(save.stars >= 1, 'stars awarded');
  const st = save.chores.snowman.state;
  assert.ok(st && st.v === 1 && st.items.length >= 10, 'snowman state saved');
  await g.wait(1200);
  await g.shot(`${P}-7-hub`);

  // hub at noon and at night (same day → the snowman stands by the house)
  for (const t of ['12:00', '22:00']) {
    const hp = await h.open('hub', { time: t, lang, reset: '0' });
    await hp.wait(1200);
    await hp.shot(`${P}-8-hub-${t.replace(':', '')}`);
    await hp.page.close();
  }

  // re-enter today: finished snowman, tweak allowed, no new stars
  const r = await h.open('chore:snowman', { time, lang, reset: '0' });
  const rs = await r.eval(() => window.__snowman());
  assert.ok(rs.revisit && rs.step === 'dress' && rs.placed.length === st.items.length, 'revisit shows the built snowman');
  await r.wait(600);
  await r.shot(`${P}-9-revisit`);
  const before = (await r.save()).stars;
  await r.tap(rs.done.x, rs.done.y);
  await r.waitForScene('hub', 240000);
  const after = await r.save();
  assert.equal(after.stars, before, 'no star farming');
  assert.equal(after.chores.snowman.timesDone, 1);
  // Call Buka: he knocks the snowman apart, state resets, scene is buildable again, stars untouched
  const b = await h.open('chore:snowman', { time, lang, reset: '0' });
  await b.wait(600);
  await b.shot(`${P}-10-before-buka`);
  // fast-forward the animation (keeps the check quick on slow machines)
  await b.eval(() => { const sc = window.__game.scene.getScene('chore:snowman'); sc.tweens.timeScale = 6; sc.time.timeScale = 6; });
  assert.ok(await b.eval(() => window.__snowman.callBuka()), 'callBuka accepted');
  await b.wait(1000);
  await b.shot(`${P}-11-buka`);
  await b.page.waitForFunction(() => { const i = window.__snowman(); return i.step === 'roll' && !i.revisit; }, null, { timeout: 90000 });
  const bi = await b.eval(() => window.__snowman());
  assert.ok(bi.ball && bi.items.every((i) => !i.placed), 'fresh buildable scene');
  const bs = await b.save();
  assert.ok(!bs.chores.snowman.state, 'saved build state reset');
  assert.equal(bs.chores.snowman.timesDone, 1);
  assert.equal(bs.stars, after.stars, 'stars unchanged');
  await b.shot(`${P}-12-after-buka`);
  await b.page.close();
  console.log('✓ snowman: completed, stars =', save.stars, 'bestStars =', save.chores.snowman.bestStars);
} finally {
  await h.close();
}
