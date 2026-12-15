// Scripted play-through of the Olivier salad chore. Run: node scripts/e2e/olivier.mjs [--lang en] [--time 22:00]
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');

const h = await startHarness();
try {
  const g = await h.open('chore:olivier', { time, lang });
  // Other agents edit files while this runs → Vite HMR would full-reload the page mid-test.
  // Swallow the HMR websocket (mock it, never forward to the server) and reload once.
  await g.page.context().routeWebSocket(/.*/, () => {});
  await g.page.reload();
  await g.page.waitForFunction(() => window.__sceneReady === 'chore:olivier', null, { timeout: 20000 });
  await g.wait(500);
  const info = () => g.eval(() => window.__olivier());
  /** Poll the scene state (headless renders slowly, so never rely on fixed sleeps). */
  const until = async (pred, what, timeout = 30000) => {
    const t0 = Date.now();
    for (;;) {
      const s = await info();
      if (pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s)}`);
      await g.wait(120);
    }
  };
  const ready = (step, sub) => (s) => s.step === step && (sub === undefined || s.sub === sub) && !s.busy;

  // 1. PEEL — potato, carrot, egg (egg: tap to crack first)
  let shot1 = false;
  for (const item of ['potato', 'carrot', 'egg']) {
    let s = await until((s) => ready(1)(s) && s.item === item, `peel ${item}`);
    if (item === 'egg') {
      await g.tap(s.cx, s.cy);
      s = await until((s) => s.cracked, 'egg cracked');
      await g.shot('olivier-1-peel-egg');
    }
    while (s.step === 1 && s.item === item && s.bands.length) {
      const b = s.bands[0];
      const pts = [];
      for (let k = 0; k <= 6; k++) pts.push([b.x0 - 10 + ((b.x1 - b.x0 + 20) * k) / 6, b.y + (k % 2 ? 3 : -3)]);
      await g.drag(pts, 16, 4);
      if (!shot1) { shot1 = true; await g.wait(150); await g.shot('olivier-1-peel'); }
      await g.wait(100);
      s = await info();
      if (process.env.DBG) console.log(item, s.step, s.item, s.bands?.length);
    }
  }

  // 2. DICE — five ingredients, even taps
  for (let i = 0; i < 5; i++) {
    let s = await until((s) => ready(2)(s) && s.chopsLeft > 0, `dice item ${i}`);
    const item = s.item;
    while (s.step === 2 && s.item === item && s.chopsLeft > 0) {
      if (i === 1 && s.chopsLeft === 3) { await g.wait(250); await g.shot('olivier-2-dice'); }
      await g.tap(s.tapX, s.tapY);
      await g.wait(220);
      s = await info();
    }
  }

  // 3. PEAS — circle around the lid, then hold to pour until "enough"
  let s = await until(ready(3, 'open'), 'can');
  await g.shot('olivier-3-can');
  while ((await info()).sub === 'open') await g.circle(s.canX, s.canY, s.stirR, 1);
  s = await until((s) => s.step === 3 && s.sub === 'pour' && s.holdX !== undefined, 'pour');
  {
    const [px, py] = await g.eval(([x, y]) => {
      const c = window.__game.canvas.getBoundingClientRect(); const k = c.width / window.__game.scale.width;
      return [c.left + x * k, c.top + y * k];
    }, [s.holdX, s.holdY]);
    await g.page.mouse.move(px, py);
    await g.page.mouse.down();
    let shotPour = false;
    await until((s) => { return s.enough; }, 'enough peas', 60000).catch(async (e) => { await g.page.mouse.up(); throw e; });
    if (!shotPour) await g.shot('olivier-3-pour');
    await g.page.mouse.up();
  }

  // 4. MAYO — zigzag over the salad until covered
  s = await until(ready(4), 'mayo');
  for (let pass = 0; pass < 8 && (await info()).step === 4; pass++) {
    s = await info();
    const rows = 7, pts = [];
    for (let r = 0; r < rows; r++) {
      const y = s.cy - s.ay + (2 * s.ay * (r + 0.5)) / rows - s.tipOff + (pass % 2) * 8;
      const w = s.ax * Math.sqrt(Math.max(0.15, 1 - ((y + s.tipOff - s.cy) / s.ay) ** 2));
      pts.push([s.cx + (r % 2 ? w : -w), y]);
    }
    if (pass === 0) {
      await g.drag(pts.slice(0, 3), 16, 10);
      await g.shot('olivier-4-mayo');
      await g.drag(pts.slice(2), 16, 10);
    } else await g.drag(pts, 16, 10);
    if (process.env.DBG) console.log('mayo pass', pass, (await info()).coverage);
  }

  // 5. MIX — three stirring turns
  s = await until(ready(5), 'mix');
  await g.circle(s.cx, s.cy, s.r, 1);
  await g.shot('olivier-5-mix');
  while ((await info()).step === 5) await g.circle(s.cx, s.cy, s.r, 1);

  // 6. SERVE — three spoonfuls into the crystal bowl, then the parsley
  for (let i = 0; i < 3; i++) {
    s = await until((s) => ready(6, 'transfer')(s) && s.scoops === i, `scoop ${i}`);
    await g.tap(s.tapX, s.tapY);
    if (i === 1) { await g.wait(400); await g.shot('olivier-6-serve'); }
  }
  s = await until((s) => s.step === 6 && s.sub === 'parsley' && s.parsleyX !== undefined, 'parsley');
  await g.wait(1200);
  await g.drag([[s.parsleyX, s.parsleyY], [(s.parsleyX + s.targetX) / 2, s.parsleyY - 60], [s.targetX, s.targetY + 50]], 16, 8);
  s = await until((s) => s.step === 7, 'done');
  await g.wait(600);
  await g.shot('olivier-6-garnish');
  await g.wait(3500);
  await g.shot('olivier-7-result');
  console.log('quality parts', JSON.stringify(await info()));

  const H = await g.eval(() => window.__game.scale.height);
  await g.tap(360, H / 2 + 190);
  await g.waitForScene('hub');
  const save = await g.save();
  assert.equal(save.chores.olivier.timesDone, 1);
  assert.ok(save.stars >= 1);
  assert.ok(save.chores.olivier.state?.servedOn, 'servedOn saved');
  await g.wait(1500);
  await g.shot('olivier-8-hub');
  console.log('✓ olivier: completed, stars =', save.stars);
} finally {
  await h.close();
}
