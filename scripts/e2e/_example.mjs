// Scripted play-through of the reference chore. Run: node scripts/e2e/_example.mjs
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const h = await startHarness();
try {
  const g = await h.open('chore:_example', { time: '17:00' });
  const H = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 5; i++) await g.tap(140 + i * 110, H * 0.42 + (i % 2) * 60);
  await g.wait(4500); // headless renders ~30 fps, game time runs slower than wall time
  await g.shot('_example-result');
  // tap "Continue" on the result card (center, +190 from middle)
  await g.tap(360, H / 2 + 190);
  await g.waitForScene('hub');
  const save = await g.save();
  assert.equal(save.chores._example.timesDone, 1);
  assert.ok(save.stars >= 1);
  console.log('✓ _example: completed, stars =', save.stars);
} finally {
  await h.close();
}
