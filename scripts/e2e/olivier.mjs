// Scripted play-through of the Olivier salad chore. Run: node scripts/e2e/olivier.mjs [--lang en] [--time 22:00] [--var festive|peas|light|apple]
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const olivierVar = arg('var', 'festive');

const h = await startHarness();
try {
  const g = await h.open('chore:olivier', { time, lang, olivierVar, olivierFast: '1' });
  // Other agents edit files while this runs → Vite HMR would full-reload the page mid-test.
  // Swallow the HMR websocket (mock it, never forward to the server) and reload once.
  await g.page.context().routeWebSocket(/.*/, () => {});
  await g.page.reload();
  await g.page.waitForFunction(() => window.__sceneReady === 'chore:olivier', null, { timeout: 20000 });
  await g.wait(500);
  const info = () => g.eval(() => window.__olivier());
  /** Poll the scene state (headless renders slowly, so never rely on fixed sleeps). */
  const until = async (pred, what, timeout = 180000) => {
    const t0 = Date.now();
    for (;;) {
      const s = await info();
      if (pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s)}`);
      await g.wait(120);
    }
  };
  const ready = (step, sub) => (s) => s.step === step && (sub === undefined || s.sub === sub) && !s.busy;

  // 0. RECIPE CARD
  let r = await until((s) => s.step === 0 && s.tapX, 'recipe card');
  await g.wait(900);
  await g.shot('olivier-0-recipe');
  await g.tap(r.tapX, r.tapY);

  // 1. BOIL — take the egg out too early once (it must hop back), then everything on green
  r = await until(ready(1), 'stove');
  for (const it of r.items) await g.tap(it.x, it.y);
  r = await until((s) => s.items?.find((i) => i.key === 'egg').p > 0.3, 'egg warming');
  { const e = r.items.find((i) => i.key === 'egg'); if (e.p < r.lo) await g.tap(e.x, e.y); }
  let shotBoil = false;
  for (let t = Date.now(); Date.now() - t < 240000;) {
    r = await info();
    if (r.step !== 1 || r.items.every((i) => i.st === 'out')) break;
    for (const it of r.items) if (it.st === 'raw' || (it.st === 'in' && it.p >= r.lo + 0.03)) await g.tap(it.x, it.y);
    if (!shotBoil && r.items.some((i) => i.p > 0.6)) { shotBoil = true; await g.shot('olivier-1-boil'); }
    await g.wait(60);
  }

  // 2. PEEL — potato, carrot
  let shot1 = false;
  for (const item of ['potato', 'carrot']) {
    let s = await until((s) => ready(2)(s) && s.item === item, `peel ${item}`);
    while (s.step === 2 && s.item === item && s.bands.length) {
      const b = s.bands[0];
      const pts = [];
      for (let k = 0; k <= 6; k++) pts.push([b.x0 - 10 + ((b.x1 - b.x0 + 20) * k) / 6, b.y + (k % 2 ? 3 : -3)]);
      await g.drag(pts, 16, 4);
      if (!shot1) { shot1 = true; await g.wait(150); await g.shot('olivier-2-peel'); }
      await g.wait(100);
      s = await info();
      if (process.env.DBG) console.log(item, s.step, s.item, s.bands?.length);
    }
  }

  // 2b. EGG — crack with three taps, then swipe every shell piece away
  r = await until((s) => ready(2)(s) && s.item === 'egg', 'egg');
  for (let i = 0; i < 6 && !(await info()).cracked; i++) { await g.tap(r.cx + (i % 3 - 1) * 30, r.cy + (i % 2 ? 30 : -30)); await g.wait(120); }
  let nShell = 0;
  for (r = await info(); r.step === 2 && r.shards?.length && nShell < 60; r = await info(), nShell++) {
    const p = r.shards[0];
    await g.drag([[p.x - 26, p.y], [p.x + 26, p.y], [p.x - 26, p.y]], 12, 5);
    if (nShell === 3) await g.shot('olivier-2-egg');
  }

  // 3. DICE — five or six ingredients
  const nDice = olivierVar === 'apple' ? 6 : 5;
  for (let i = 0; i < nDice; i++) {
    let s = await until((s) => ready(3)(s) && s.chopsLeft > 0, `dice item ${i}`);
    const item = s.item;
    while (s.step === 3 && s.item === item && s.chopsLeft > 0) {
      if (i === 1 && s.chopsLeft === 3) { await g.wait(250); await g.shot('olivier-3-dice'); }
      await g.tap(s.tapX, s.tapY);
      await g.wait(220);
      s = await info();
    }
  }

  // 4. PEAS — circle around the lid, then hold to pour until "enough"
  let s = await until(ready(4, 'open'), 'can');
  await g.shot('olivier-4-can');
  for (let i = 0; (await info()).sub === 'open'; i++) { await g.circle(s.canX, s.canY, s.stirR, 0.75); if (!i) await g.shot('olivier-4-opener'); }
  // the last opener circle can still be held when pouring starts (slow headless frames) and pour the peas itself
  s = await until((s) => (s.step === 4 && s.sub === 'pour' && s.holdX !== undefined) || s.step >= 5, 'pour');
  if (s.step === 4) {
    const [px, py] = await g.eval(([x, y]) => {
      const c = window.__game.canvas.getBoundingClientRect(); const k = c.width / window.__game.scale.width;
      return [c.left + x * k, c.top + y * k];
    }, [s.holdX, s.holdY]);
    await g.page.mouse.move(px, py);
    await g.page.mouse.down();
    let shotPour = false;
    await until((s) => { return s.enough; }, 'enough peas', 180000).catch(async (e) => { await g.page.mouse.up(); throw e; });
    if (!shotPour) await g.shot('olivier-4-pour');
    await g.page.mouse.up();
  }

  // 5. MAYO — squeeze in short strokes until the gauge is green, then "enough"
  s = await until(ready(5), 'mayo');
  await g.wait(500);
  for (let pass = 0; pass < 40; pass++) {
    s = await info();
    if (s.amount >= s.lo + 0.04) break;
    const y = s.cy - s.ay * 0.6 + ((pass % 5) / 4) * s.ay * 1.1 - s.tipOff;
    await g.drag([[s.cx - s.ax * 0.7, y], [s.cx + s.ax * 0.7, y + 6]], 16, 8);
  }
  await g.shot('olivier-5-mayo');
  // slow headless frames can overshoot in one stroke; the game allows it (lower rating), so only warn
  if (s.amount > s.hi) console.warn(`! mayo overshoot at headless speed (${s.amount.toFixed(2)})`);
  await g.tap(s.doneX, s.doneY);

  // 6. MIX — stirring turns
  s = await until(ready(6), 'mix');
  await g.circle(s.cx, s.cy, s.r, 1);
  await g.shot('olivier-6-mix');
  while ((await info()).step === 6) await g.circle(s.cx, s.cy, s.r, 1);

  // 7. SERVE — three spoonfuls into the crystal bowl, then the garnish
  for (let i = 0; i < 3; i++) {
    s = await until((s) => ready(7, 'transfer')(s) && s.scoops === i, `scoop ${i}`);
    await g.tap(s.tapX, s.tapY);
    if (i === 1) { await g.wait(400); await g.shot('olivier-7-serve'); }
  }
  for (let left = olivierVar === 'festive' ? 3 : 1; left > 0; left--) {
    s = await until((s) => s.step === 7 && s.sub === 'garnish' && s.pieceX !== undefined && s.left === left, `garnish ${left}`);
    await g.wait(250);
    await g.drag([[s.pieceX, s.pieceY], [(s.pieceX + s.targetX) / 2, s.pieceY - 60], [s.targetX, s.targetY + 50]], 16, 8);
  }

  // 8. TASTE — grandma's verdict, then the result card
  await until((s) => s.step === 9, 'verdict');
  await g.shot('olivier-8-taste');
  await g.wait(4500);
  await g.shot('olivier-9-result');
  console.log('quality parts', JSON.stringify(await info()));

  const H = await g.eval(() => window.__game.scale.height);
  await g.tap(360, H / 2 + 190);
  await g.waitForScene('hub');
  const save = await g.save();
  assert.equal(save.chores.olivier.timesDone, 1);
  assert.ok(save.stars >= 2, `stars ${save.stars}`); // 3★ unless the headless mayo overshoot cost one
  assert.ok(save.chores.olivier.state?.servedOn, 'servedOn saved');
  await g.wait(1500);
  await g.shot('olivier-10-hub');
  console.log('✓ olivier: completed, stars =', save.stars);
} finally {
  await h.close();
}
