// Scripted game of the HOCKEY chore (pond). Run:
//   node scripts/e2e/hockey.mjs [--lang en] [--run 0|2] [--tag -x]
// Clears the rink with a real finger drag (zigzag, falls back to __hockey.clearAll), takes 6 shots with the deterministic
// __hockey.autoShoot helper (+ one real mouse flick), waits for the result card, Continue → pond, asserts the save.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const run = arg('run', '');
const tag = arg('tag', run ? `-run${run}` : '');

const h = await startHarness();
try {
  const params = { time: '17:00', lang };
  if (run !== '') params.hockeyRun = run;
  const g = await h.open('chore:hockey', params);
  const S = () => g.eval(() => ({ ...window.__hockey, puck: window.__hockey.puck, goalie: window.__hockey.goalie, dog: window.__hockey.dog, rink: window.__hockey.rink }));
  const shot = (n) => g.shot(`hockey${tag}-${n}`);
  let s = await S();
  console.log(`H=${s.H} dog=${!!s.dog} goalieSpeed=${s.plan.goalieSpeed.toFixed(2)} state=${s.state}`);
  await shot('0-start');

  // 1) clear the ice: zigzag drag
  const r = s.rink, pts = [];
  let dir = 1;
  for (let y = r.y + 36; y < r.y + r.h - 10; y += 56) {
    const xa = dir > 0 ? r.x + 20 : r.x + r.w - 20, xb = dir > 0 ? r.x + r.w - 20 : r.x + 20;
    pts.push([xa, y], [xb, y]); dir = -dir;
  }
  const half = Math.ceil(pts.length / 2);
  await g.drag(pts.slice(0, half), 8, 6);
  s = await S();
  assert.ok(s.cleared > 0.3 && s.state === 'clear', `half clear: ${s.cleared}`);
  await shot('1-clearing');
  await g.drag(pts.slice(half - 1), 8, 6);
  s = await S();
  if (s.state === 'clear') { console.log(`drag reached ${s.cleared}; finishing with clearAll`); await g.eval(() => window.__hockey.clearAll()); }
  await g.page.waitForFunction(() => window.__hockey.state === 'shoot', null, { timeout: 90000 });
  console.log('rink clear, shooting');
  await g.wait(600);
  await shot('2-shoot');

  // 2) six shots
  let goalShot = false;
  for (let i = 0; i < s.shotsTotal; i++) {
    await g.page.waitForFunction(() => window.__hockey.puck.ready, null, { timeout: 90000 });
    if (i === 0) {
      // a real flick from the puck straight at the goal (just checks the pointer path: it launches a shot)
      s = await S();
      const p = s.puck;
      await g.drag([[p.x, p.y], [p.x, p.y - 60], [p.x, p.y - 140]], 8, 2);
      await g.page.waitForFunction(() => window.__hockey.taken >= 1, null, { timeout: 5000 });
    } else {
      const plan = await g.eval(() => window.__hockey.autoShoot());
      console.log(`shot ${i + 1}: aim x=${plan.tx} v=${plan.v} ok=${plan.ok}`);
    }
    if (!goalShot) {
      await g.page.waitForFunction(() => window.__hockey.goals > 0, null, { timeout: 4000 }).then(() => { goalShot = true; }, () => {});
      if (goalShot) { await g.wait(250); await shot('3-goal'); }
    }
    // headless frames can be seconds long: push the simulation along until the shot is over
    for (let k = 0; k < 60 && (await g.eval(() => window.__hockey.results.length)) < i + 1; k++) { await g.eval(() => window.__hockey.advance(1)); await g.wait(100); }
    await g.page.waitForFunction((n) => window.__hockey.results.length >= n, i + 1, { timeout: 90000 });
  }
  s = await S();
  console.log(`goals ${s.goals}/${s.shotsTotal} results=${s.results.join(',')}`);
  await g.page.waitForFunction(() => window.__hockey.done, null, { timeout: 90000 });
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:hockey').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 240000 });
  await g.wait(2500);
  await shot('4-result');
  // Continue → the pond lobby (or the village map at the pond); the card animates slowly on a loaded machine, so keep tapping
  const back = () => g.page.waitForFunction(() => ['pond', 'map'].includes(window.__sceneReady), null, { timeout: 40000 }).then(() => true, () => false);
  for (let k = 0; k < 6 && !(await back()); k++) await g.tap(360, s.H / 2 + 190);
  const where = await g.eval(() => window.__sceneReady);
  assert.ok(['pond', 'map'].includes(where), `left the chore, now in ${where}`);
  const save = await g.save();
  assert.equal(save.chores.hockey.timesDone, 1, 'timesDone');
  assert.ok(save.chores.hockey.bestStars >= 1, 'stars ≥ 1');
  assert.equal(save.chores.hockey.state.goals, s.goals, 'goals saved');
  assert.ok(s.goals >= 4, `expected ≥4 goals from autoShoot, got ${s.goals}`);
  assert.deepEqual(g.errors.filter((e) => !/favicon/i.test(e)), [], 'no page errors');
  console.log(`✓ hockey: ${s.goals}/${s.shotsTotal} goals, ${save.chores.hockey.bestStars}★, back at the pond (${where})`);
} finally {
  await h.close();
}
