// POND LOBBY. Run: node scripts/e2e/pond.mjs [--lang en] [--time 17:00]
//   hub → map → «Пруд» → pond lobby (window.__pond.spots) → skating spot → chore:skating → finish → Continue → back in the
//   pond lobby (played-today chip drawn) → ← → map at the pond. Fails on any page error.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const T = 120000;
const h = await startHarness();
try {
  const g = await h.open('map', { time: arg('time', '17:00'), lang: arg('lang', 'ru'), skateFast: '1' });
  const idle = (key) => g.page.waitForFunction((k) => {
    const s = window.__game.scene.getScene(k);
    return window.__sceneReady === k && s && s.scene.isActive() && !s.cameras.main.fadeEffect.isRunning;
  }, key, { timeout: T });
  await idle('map');
  const pondSpot = (await g.eval(() => window.__map)).spots.find((s) => s.id === 'pond');
  await g.tap(pondSpot.pill.x, pondSpot.pill.y);
  await g.page.waitForFunction(() => window.__map.state === 'walking', null, { timeout: T });
  await g.tap(360, 300); // skip the walk
  await g.waitForScene('pond', T);
  await idle('pond');
  let p = await g.eval(() => window.__pond);
  assert.ok(p.ready && p.spots.includes('skating'), 'pond lists skating: ' + p.spots);
  console.log('✓ map → pond lobby; spots:', p.spots.join(','));
  await g.shot('pond-1-lobby');

  await g.tap(p.pos.skating.x, p.pos.skating.y);
  await g.waitForScene('chore:skating', T);
  await idle('chore:skating');
  await g.wait(1200);
  await g.eval(() => window.__skating.finishNow());
  await g.page.waitForFunction(() => window.__skating.done, null, { timeout: T });
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:skating').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: T });
  const H = await g.eval(() => window.__game.scale.height);
  await g.tap(360, H / 2 + 190);
  await g.waitForScene('pond', T);
  await idle('pond');
  assert.equal((await g.save()).chores.skating.timesDone, 1, 'skating saved');
  await g.wait(800);
  await g.shot('pond-2-done');
  console.log('✓ skating → back in the pond lobby');

  await g.tap(74, 74);
  await g.waitForScene('map', T);
  await idle('map');
  assert.equal((await g.eval(() => window.__map)).at, 'pond', 'map at the pond');
  console.log('✓ pond ← → map');
  assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log('✓ pond e2e passed');
} finally {
  await h.close();
}
