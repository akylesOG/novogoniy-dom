// «Канатная дорога» extras: the free ride and the ride of the day both run to a station and a result card
// (the free ride used to roll off the end of its rope forever).   node scripts/e2e/cablecar-extras.mjs
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';
const h = await startHarness({});
try {
  for (const [name, params] of [['free', { ccFree: '1', ccX: '24000' }], ['daily', { ccDaily: '5' }]]) {
    const g = await h.open('chore:cablecar', { lang: 'ru', ccLoad: '1', ...params });
    const st = () => g.eval(() => { const c = window.__cablecar, r = c.run; return { mode: c.mode, x: Math.round(r?.drive.x ?? 0), end: r?.line.end ?? 0, phase: r?.phase }; });
    for (let i = 0; i < 100 && (await st()).phase !== 'load'; i++) await g.wait(100);
    await g.wait(1500); await g.tap(360, (await g.eval(() => window.__game.scale.height)) - 90); await g.wait(1200);
    assert.equal((await st()).phase, 'run', name + ' started'); await g.eval(() => { window.__cablecar.run.want = 1; });
    const T = Date.now(); let s = await st(); while (s.mode !== 'result') { assert.ok(Date.now() - T < 150000, `${name} never ended ${JSON.stringify(s)}`); assert.ok(s.x < s.end + 200, `${name} rolled past the station ${JSON.stringify(s)}`); await g.wait(1000); s = await st(); }
    await g.page.screenshot({ path: `tests/shots/e2e/cablecar-extras-${name}.png` }); console.log(`  ${name}: arrived at ${s.x}/${s.end} in ${Math.round((Date.now() - T) / 1000)}s`);
  }
  console.log('  OK cablecar-extras');
} finally { await h.close(); }
