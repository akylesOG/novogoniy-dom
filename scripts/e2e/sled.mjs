// Scripted ride of the SLEDDING chore. Run: node scripts/e2e/sled.mjs [--lang en] [--time 22:00] [--tag -night] [--full]
// Uses ?sledFast=1 (short route) unless --full. Polls window.__sled; taps on each kicker ramp (the pop fires at the lip),
// photographs the ride mid-air, waits for the end, Continue → hub, asserts the save.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '12:00');
const tag = arg('tag', '');
const full = process.argv.includes('--full');

const h = await startHarness();
try {
  const params = { time, lang };
  if (!full) params.sledFast = '1';
  const g = await h.open('chore:sled', params);
  const S = () => g.eval(() => window.__sled);
  const until = async (pred, what, timeout = 60000) => {
    const t0 = Date.now();
    for (;;) {
      const s = await S();
      if (pred(s)) return s;
      if (Date.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}: ${JSON.stringify(s)}`);
      await g.wait(40);
    }
  };
  const shot = (name) => g.shot(`sled${tag}-${name}`);
  const tapAt = async () => {
    const [px, py] = await g.eval(() => {
      const c = window.__game.canvas.getBoundingClientRect(); const k = c.width / window.__game.scale.width;
      return [c.left + 360 * k, c.top + window.__sled.H * 0.75 * k];
    });
    await g.page.mouse.move(px, py); await g.page.mouse.down(); await g.page.mouse.up();
  };

  let s = await S();
  console.log('H =', s.H, 'phase =', s.phase, 'len =', s.len, 'stars =', s.starsTotal);
  await shot('0-start');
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

  await g.tap(360, s.H / 2 + 190);
  await g.waitForScene('hub', 90000);
  const save = await g.save();
  assert.equal(save.chores.sled.timesDone, 1, 'timesDone');
  assert.ok(save.chores.sled.bestStars >= 1, 'stars ≥ 1');
  assert.ok(save.stars >= 1, 'balance ≥ 1');
  assert.ok(s.starsGot >= 1, `collected some stars (got ${s.starsGot})`);
  await g.wait(5000);
  await shot('5-hub');
  console.log('✓ sled: completed, stars collected =', s.starsGot, '/', s.starsTotal, 'rating =', save.chores.sled.bestStars);
} finally {
  await h.close();
}
