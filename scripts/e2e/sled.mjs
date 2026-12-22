// Scripted ride of the SLEDDING chore. Run: node scripts/e2e/sled.mjs [--lang en] [--time 22:00] [--tag -night] [--full]
// Uses ?sledFast=1 (short route) unless --full. Polls window.__sled; taps on each kicker ramp (the pop fires at the lip),
// photographs the ride mid-air, waits for the end, Continue → hub, asserts the save.
// Then (unless --classic-only) the downhill modes: track 1 from the select grid on autopilot (snowflakes saved) and an
// endless run (?sledFast=1) that crashes 3× via __sled.crash() and must save its best distance.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '12:00');
const tag = arg('tag', '');
const full = process.argv.includes('--full');
const classicOnly = process.argv.includes('--classic-only');

const h = await startHarness();
try {
  const params = { time, lang };
  if (!full) params.sledFast = '1';
  const g = await h.open('chore:sled', params);
  const poll = async (pg, pred, what, timeout = 60000, every = 40) => {
    const t0 = Date.now();
    for (;;) {
      const s = await pg.eval(() => { const o = window.__sled; if (!o) return o; const r = {}; for (const k in o) if (typeof o[k] !== 'function') r[k] = o[k]; return r; });
      if (s && pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s)}`);
      await pg.wait(every);
    }
  };
  const S = () => g.eval(() => window.__sled);
  const until = (pred, what, timeout) => poll(g, pred, what, timeout);
  const shot = (name) => g.shot(`sled${tag}-${name}`);
  const tapAt = async () => {
    const [px, py] = await g.eval(() => {
      const c = window.__game.canvas.getBoundingClientRect(); const k = c.width / window.__game.scale.width;
      return [c.left + 360 * k, c.top + window.__sled.H * 0.75 * k];
    });
    await g.page.mouse.move(px, py); await g.page.mouse.down(); await g.page.mouse.up();
  };

  // the mode picker comes first: pick «Обычная»
  let s = await until((s) => s.state === 'menu' && s.menu, 'mode picker', 20000);
  await shot('0-menu');
  await g.tap(...s.menu.normal);
  s = await until((s) => s.state === 'intro' || s.state === 'ride', 'classic intro', 20000);
  console.log('H =', s.H, 'phase =', s.phase, 'len =', s.len, 'stars =', s.starsTotal);
  s = await until((s) => s.state === 'ride' && s.speed > 100, 'ride start');

  let shotAir = false, hops = 0;
  const tapped = new Set();
  while (!(s = await S()).done && s.state === 'ride') {
    const k = s.nextKicker;
    if (k !== null && !tapped.has(k) && s.x > s.nextKickerStart - 60 && !s.airborne) {
      tapped.add(k);
      await tapAt();
      hops++;
    }
    if (!shotAir && s.airborne && hops > 0 && s.x > s.nextKickerStart - 2000) { shotAir = true; await shot('1-midair'); }
    if (s.x > s.len * 0.5 && !g._mid) { g._mid = true; await shot('2-mid'); }
    await g.wait(30);
  }
  console.log('kicker taps:', hops);
  s = await until((s) => s.state === 'end' || s.state === 'done', 'stop', 90000);
  await shot('3-finish');
  s = await until((s) => s.done, 'done', 90000);
  console.log(`stars: ${s.starsGot}/${s.starsTotal}`);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:sled').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 60000 });
  await g.wait(6000);
  await shot('4-result');

  // Continue → back to the mode picker; ← on the picker → hub
  await g.tap(360, s.H / 2 + 190);
  await g.page.waitForFunction(() => window.__sled?.state === 'menu' && window.__sled.menu?.tracks, null, { timeout: 90000 });
  await g.eval(() => window.__game.scene.getScene('chore:sled').exitToHub());
  await g.waitForScene('hub', 90000);
  const save = await g.save();
  assert.equal(save.chores.sled.timesDone, 1, 'timesDone');
  assert.ok(save.chores.sled.bestStars >= 1, 'stars ≥ 1');
  assert.ok(save.stars >= 1, 'balance ≥ 1');
  assert.ok(s.starsGot >= 1, `collected some stars (got ${s.starsGot})`);
  await g.wait(5000);
  await shot('5-hub');
  console.log('✓ sled: completed, stars collected =', s.starsGot, '/', s.starsTotal, 'rating =', save.chores.sled.bestStars);

  if (!classicOnly) {
    // ── «Трассы»: track 1 from the select grid, autopilot ──
    await g.page.close(); // a hidden-but-running hub page would halve the frame rate
    const g2 = await h.open('chore:sled', { time, lang, sledMode: 'tracks', sledFast: '1', sledAuto: '1' });
    let d = await poll(g2, (d) => d.mode === 'tracks' && d.state === 'select' && d.cards?.length === 12, 'track select');
    await g2.tap(...d.cards[0]);
    d = await poll(g2, (d) => d.state === 'ride' && d.track === 0, 'track 1 ride', 30000);
    d = await poll(g2, (d) => d.progress > 0.45, 'track 1 halfway', 240000, 250);
    await g2.shot(`sled${tag}-6-track1`);
    d = await poll(g2, (d) => d.state === 'result', 'track 1 result', 240000, 250);
    let sv = await g2.save();
    assert.ok(sv.chores.sled?.state?.dh?.flakes?.[0] >= 1, `track 1 snowflakes saved (${JSON.stringify(sv.chores.sled?.state)})`);
    await g2.wait(2500);
    await g2.shot(`sled${tag}-7-track1-result`);
    console.log(`✓ track 1: got ${d.got}/${d.totalPick}, crashes ${d.crashes}, flakes ${sv.chores.sled.state.dh.flakes[0]}`);
    // ← steps back: track result → track grid → mode picker → (pays once) result card → hub
    const back2 = () => g2.eval(() => window.__game.scene.getScene('chore:sled').exitToHub());
    await back2();
    d = await poll(g2, (d) => d.mode === 'tracks' && d.state === 'select', 'track grid after ←');
    await back2();
    await g2.page.waitForFunction(() => window.__sled?.mode === 'normal' && window.__sled.state === 'menu', null, { timeout: 30000 });
    const before = (await g2.save()).chores.sled?.timesDone ?? 0;
    await back2();
    await g2.page.waitForFunction(() => window.__game.scene.getScene('chore:sled').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 60000 });
    assert.equal((await g2.save()).chores.sled.timesDone, before + 1, 'tracks session paid once on leaving');
    console.log('✓ tracks: ← steps back to grid → picker → pays once');

    // ── «Бесконечная»: ride a bit, then 3 crashes → run over, best distance saved ──
    await g2.page.close();
    const g3 = await h.open('chore:sled', { time, lang, sledMode: 'endless', sledFast: '1', sledAuto: '1' });
    d = await poll(g3, (d) => d.mode === 'endless' && d.state === 'ride', 'endless ride', 30000);
    d = await poll(g3, (d) => d.dist >= 60, 'endless 60 m', 240000, 250);
    await g3.shot(`sled${tag}-8-endless`);
    for (let i = 0; i < 3; i++) { await g3.eval(() => window.__sled.crash()); await g3.wait(250); }
    d = await poll(g3, (d) => d.state === 'result', 'endless result', 30000);
    sv = await g3.save();
    const best = sv.chores.sled?.state?.dh?.best?.normal ?? 0;
    assert.ok(best >= 60, `best distance saved (${best})`);
    assert.equal(d.hearts, 0, 'hearts spent');
    await g3.wait(1500);
    await g3.shot(`sled${tag}-9-endless-result`);
    console.log(`✓ endless: best ${best} m, gingerbread ${d.ginger}, combo seen, scenery ${d.scenery}`);
  }
} finally {
  await h.close();
}
