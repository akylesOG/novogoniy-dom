// Scripted play-through of the SPARKLERS chore. Run: node scripts/e2e/sparklers.mjs [--lang en] [--time 21:00] [--tag -en]
// Uses ?sparkFast=1 (5-second sparklers); the trace runs with a long burn via __sparklers.setBurn(). Reads state + the current shape's strokes from window.__sparklers:
// lights a sparkler, traces shapes along their strokes, draws freeform, burns through all 3 sparklers,
// launches fireworks by taps + a held volley, pops a party popper, taps Done, Continue → hub.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '21:00');
const tag = arg('tag', '');

const h = await startHarness();
try {
  const g = await h.open('chore:sparklers', { time, lang, sparkFast: '1' });
  const S = () => g.eval(() => window.__sparklers.info());
  const until = async (pred, what, timeout = 60000) => {
    const t0 = Date.now();
    for (;;) {
      const s = await S();
      if (pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s)}`);
      await g.wait(80);
    }
  };
  const shot = (name) => g.shot(`sparklers${tag}-${name}`);
  const env = await g.eval(() => ({ H: window.__sparklers.H, box: window.__sparklers.box, poppers: window.__sparklers.poppers, zone: window.__sparklers.zone, groundY: window.__sparklers.groundY }));
  console.log('H =', env.H, 'zone', env.zone);
  await shot('0-start');

  /** Densify a stroke so the drag passes every dot (game units). */
  const dense = (pts, step = 14) => {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / step));
      for (let k = 1; k <= n; k++) out.push([ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n]);
    }
    return out;
  };
  // game units → CSS px, computed once (per-point page round-trips are too slow in a loaded headless browser)
  const K = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left, c.top, c.width / window.__game.scale.width]; });
  const px = ([x, y]) => [K[0] + x * K[2], K[1] + y * K[2]];
  /** Trace the current shape stroke by stroke while the sparkler is lit (stops as soon as the shape counts). */
  const traceShape = async () => {
    const sh = await g.eval(() => window.__sparklers.shape());
    if (!sh) return null;
    for (const st of sh.strokes) {
      const s = await S();
      const cur = await g.eval(() => window.__sparklers.shape());
      if (!s.lit || !cur || cur.id !== sh.id) break;
      const [sx, sy] = px(st[0]);
      await g.page.mouse.move(sx, sy); await g.page.mouse.down();
      for (const p of dense(st, 24).slice(1)) { const [x, y] = px(p); await g.page.mouse.move(x, y, { steps: 2 }); }
      await g.page.mouse.up();
      await g.wait(60);
    }
    return sh.id;
  };
  const light = async () => {
    await until((s) => s.step === 'light', 'light step');
    await g.tap(env.box.x, env.box.y);
    await until((s) => s.lit, 'lit');
  };

  // 1. LIGHT the first sparkler and TRACE today's first shape (long burn so a slow/fast headless frame rate can't race the drag)
  await g.eval(() => window.__sparklers.setBurn(60));
  await light();
  await g.wait(200);
  await shot('1-lit');
  const before = (await S()).shapesDone;
  const id1 = await traceShape();
  let s = await S();
  console.log('traced', id1, '→ shapesDone', s.shapesDone);
  await shot('2-traced');
  assert.ok(s.shapesDone > before, `first shape traced (${JSON.stringify(s)})`);

  // 2. FREEFORM: a swirl held down for the long-exposure screenshot
  if ((await S()).lit) {
    const cx = 360, cy = env.zone.top + 160;
    const pts = [];
    for (let i = 0; i <= 40; i++) { const a = (i / 40) * Math.PI * 3; pts.push([cx + Math.cos(a) * (40 + i * 2.5), cy + Math.sin(a) * (30 + i * 1.6)]); }
    const toPx = async (x, y) => px([x, y]);
    const [fx, fy] = await toPx(...pts[0]);
    await g.page.mouse.move(fx, fy); await g.page.mouse.down();
    for (const p of pts.slice(1)) { const [x, y] = await toPx(...p); await g.page.mouse.move(x, y); await g.wait(10); }
    await g.page.screenshot({ path: 'tests/shots/e2e/sparklers' + tag + '-3-freeform.png' });
    console.log('tests/shots/e2e/sparklers' + tag + '-3-freeform.png');
    await g.page.mouse.up();
  }

  // 3. BURN THROUGH the remaining sparklers (shorter now: headless frames are slow), tracing what we can
  await g.eval(() => window.__sparklers.setBurn(3));
  while ((await S()).sparklersLeft > 0) {
    await light();
    if ((await S()).sparklersLeft === 1) await traceShape();
    s = await S();
    console.log('sparklersLeft', s.sparklersLeft, 'shapesDone', s.shapesDone);
    if (s.sparklersLeft === 1) await shot('4-second');
  }
  s = await until((s) => s.step === 'fireworks' && !s.lit, 'fireworks step', 90000);
  await g.wait(600);
  await shot('5-fireworks-hint');

  // 4. FIREWORKS: taps across the sky + one held volley
  const sky = [[180, 0.35], [520, 0.3], [360, 0.5], [250, 0.62], [560, 0.55], [420, 0.4]];
  for (const [x, f] of sky) {
    const y = env.zone.top + (env.groundY - env.zone.top) * f;
    await g.tap(x, y);
    await g.wait(250);
  }
  await until((s) => s.launches >= 6, '6 launches');
  await g.page.waitForFunction(() => window.__sparklers.particles > 150, null, { timeout: 60000 }).catch(() => {});
  await shot('6-bursts');
  // hold the finger on the sky until the volley has fired a few rockets (game time is slow in headless)
  const l0 = (await S()).launches;
  const [hx, hy] = px([360, env.zone.top + 200]);
  await g.page.mouse.move(hx, hy); await g.page.mouse.down();
  s = await until((s) => s.launches >= Math.max(8, l0 + 3), 'volley', 120000);
  await g.page.mouse.up();
  console.log('launches', s.launches);
  await g.page.waitForFunction(() => window.__sparklers.particles > 150, null, { timeout: 60000 }).catch(() => {});
  await shot('7-volley');

  // 5. PARTY POPPER
  await g.tap(env.poppers[1].x, env.poppers[1].y);
  await g.page.waitForFunction(() => window.__sparklers.poppersPopped >= 1, null, { timeout: 10000 });
  await g.wait(350);
  await shot('8-popper');

  // 6. DONE → result → hub
  await g.page.waitForFunction(() => !!window.__sparklers.done, null, { timeout: 20000 });
  await g.wait(800);
  await shot('9-done-button');
  const done = await g.eval(() => window.__sparklers.done);
  await g.tap(done.x, done.y);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:sparklers').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 60000 });
  await g.wait(5000);
  await shot('10-result');
  await g.tap(360, env.H / 2 + 190);
  await g.waitForScene('hub', 90000);
  const save = await g.save();
  assert.equal(save.chores.sparklers.timesDone, 1, 'timesDone');
  assert.ok(save.chores.sparklers.bestStars >= 1, 'stars ≥ 1');
  assert.ok(save.stars >= 1, 'balance ≥ 1');
  await g.wait(4000);
  await shot('11-hub');
  console.log('✓ sparklers: completed, shapes =', save.chores.sparklers.state?.shapes, 'stars =', save.chores.sparklers.bestStars);
} finally {
  await h.close();
}
