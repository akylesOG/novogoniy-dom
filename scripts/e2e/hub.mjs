// Hub smoke test. Run: node scripts/e2e/hub.mjs
// Opens the hub (debug=1 so the _example chore has a hotspot), taps it, returns via the back button,
// plays the example to completion and checks the played-today ★ chip + star pill, replays it, then opens Settings
// via ⚙ and comes back. Fails on any page error.
// NOTE: headless software-GL can run at only a few fps under load and Phaser clamps delta, so game time
// can crawl — all waits here poll for state with generous timeouts instead of fixed sleeps.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const T = 90000;
const h = await startHarness();
try {
  const g = await h.open('hub', { time: '17:00', debug: '1' });
  const H = await g.eval(() => window.__game.scale.height);
  // must match src/scenes/hub/layout.ts
  const groundY = Math.round(H * 0.52 + 100);
  const floorY = groundY - 36;
  const ex = { x: 138, y: floorY - 150 };
  const back = { x: 74, y: 74 }; // uiRows: left+46, top+38 (no safe-area insets in emulation)
  const sceneIdle = (key) => g.page.waitForFunction((k) => {
    const s = window.__game.scene.getScene(k);
    return window.__sceneReady === k && s && s.scene.isActive() && !s.cameras.main.fadeEffect.isRunning;
  }, key, { timeout: T });
  const goTo = async (x, y, key) => { await g.tap(x, y); await g.waitForScene(key, T); await sceneIdle(key); };

  await sceneIdle('hub');
  await g.shot('hub-start');
  const zones = await g.eval(() => window.__game.scene.getScene('hub').children.list
    .filter((o) => o.type === 'Zone' && o.getData('choreId')).map((z) => z.getData('choreId')));
  assert.ok(zones.includes('_example'), 'debug shows the _example hotspot');

  // hotspot → chore → back
  await goTo(ex.x, ex.y, 'chore:_example');
  console.log('✓ hotspot opened chore:_example');
  await goTo(back.x, back.y, 'hub');
  console.log('✓ back button returned to hub');

  // play the example chore to completion → hub shows the done badge and the new star balance
  await goTo(ex.x, ex.y, 'chore:_example');
  for (let i = 0; i < 5; i++) await g.tap(140 + i * 110, H * 0.42 + (i % 2) * 60);
  await g.page.waitForFunction(() => JSON.parse(localStorage.getItem('cozy-ny.save') || '{}').chores?._example?.timesDone === 1, null, { timeout: T });
  // wait for the result card to settle, then "Continue"
  await g.page.waitForFunction(() => {
    const s = window.__game.scene.getScene('chore:_example');
    return s.children.list.some((o) => o.type === 'Container' && o.depth === 3001 && o.alpha > 0.99);
  }, null, { timeout: T });
  await goTo(360, H / 2 + 190, 'hub');
  const save = await g.save();
  assert.equal(save.chores._example.timesDone, 1);
  const texts = await g.eval(() => window.__game.scene.getScene('hub').children.list
    .filter((o) => o.type === 'Container').flatMap((c) => c.list).filter((o) => o.type === 'Text').map((t) => t.text));
  assert.ok(texts.some((t) => t.includes(String(save.stars))), `star pill shows ${save.stars}: ${texts.join('|')}`);
  assert.ok(!texts.includes('✓'), 'no "finished" ✓ on a replayable chore');
  const chip = await g.eval(() => window.__game.scene.getScene('hub').children.list
    .filter((o) => o.type === 'Container' && o.depth === 900)
    .some((c) => c.list.some((o) => o.texture?.key === 'star') && c.list.some((o) => o.texture?.key === 'spark')));
  assert.ok(chip, 'played-today chip with today\'s ★ and a play-again sparkle');
  await g.shot('hub-done-badge');
  console.log('✓ chore completed, badge shown, stars =', save.stars);

  // a done chore stays replayable
  await goTo(ex.x, ex.y, 'chore:_example');
  await goTo(back.x, back.y, 'hub');
  console.log('✓ done chore is replayable');

  // settings and back
  await goTo(back.x, back.y, 'settings');
  await goTo(back.x, back.y, 'hub');
  console.log('✓ settings ⚙ and back');

  assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log('✓ hub e2e passed');
} finally {
  await h.close();
}
