// VILLAGE MAP play-through. Run: node scripts/e2e/map.mjs [--lang en] [--time 17:00]
//   hub → signpost «В деревню» → map → places without chores say «Скоро!» → pick card (test hook) →
//   pond → the kid walks (tap skips) → the POND lobby → skating spot → chore:skating → finish → result → Continue → back to the
//   pond lobby → ← → the MAP (at the pond)
//   → «Дом» → the kid walks home → hub. Fails on any page error.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const lang = arg('lang', 'ru');
const time = arg('time', '17:00');
const T = 120000;

const h = await startHarness();
try {
  const g = await h.open('hub', { time, lang, skateFast: '1' });
  const idle = (key) => g.page.waitForFunction((k) => {
    const s = window.__game.scene.getScene(k);
    return window.__sceneReady === k && s && s.scene.isActive() && !s.cameras.main.fadeEffect.isRunning;
  }, key, { timeout: T });
  await idle('hub');

  // ── hub: the signpost
  const sign = await g.eval(() => {
    const z = window.__game.scene.getScene('hub').children.list.find((o) => o.type === 'Zone' && o.getData('mapsign'));
    return z ? { x: z.x, y: z.y } : null;
  });
  assert.ok(sign, 'hub has the map signpost');
  const signText = await g.eval(() => window.__game.scene.getScene('hub').children.list
    .filter((o) => o.type === 'Container').flatMap((c) => c.list).filter((o) => o.type === 'Text').map((t) => t.text).join('|'));
  assert.ok(/деревню|village/.test(signText), 'signpost label: ' + signText);
  await g.shot('map-0-hub-sign');
  await g.tap(sign.x, sign.y);
  await g.waitForScene('map', T);
  await idle('map');
  let m = await g.eval(() => window.__map);
  console.log('✓ signpost → map; places:', m.spots.map((s) => `${s.id}${s.soon ? '(soon)' : `[${s.chores.join(',')}]`}`).join(' '));
  await g.shot('map-1-map');
  const pond = m.spots.find((s) => s.id === 'pond');
  assert.ok(pond.chores.includes('skating'), 'pond lists the skating chore');

  // ── places with no chores yet say «Скоро!»
  for (const sp of m.spots.filter((s) => s.soon)) {
    const before = await g.eval(() => window.__map.soons.n);
    await g.tap(sp.pill.x, sp.pill.y);
    await g.page.waitForFunction((n) => window.__map.soons.n > n, before, { timeout: T });
    const so = await g.eval(() => window.__map.soons);
    assert.equal(so.at, sp.id, `bubble for ${sp.id}`);
    assert.ok(/Скоро|Soon/.test(so.text), `«Скоро» shown for ${sp.id}: ${so.text}`);
    if (!g._soonShot) { g._soonShot = true; await g.shot('map-2-soon'); }
    m = await g.eval(() => window.__map);
    assert.equal(m.state, 'idle', 'no walk for a place without chores');
    console.log(`✓ ${sp.id}: «Скоро!»`);
  }

  // ── pick card (normally shown for places with several chores) — via the test hook
  await g.eval(() => window.__map.openCard('pond'));
  await g.page.waitForFunction(() => window.__map.card, null, { timeout: T });
  await g.wait(900);
  await g.shot('map-3-card');
  await g.eval(() => window.__game.scene.getScene('map').closeCard());
  await g.page.waitForFunction(() => !window.__map.card && window.__map.state === 'idle', null, { timeout: T });
  console.log('✓ pick card opens / closes');

  await g.wait(1000); // let the card shade finish fading
  // ── pond → kid walks → pond lobby
  await g.tap(pond.pill.x, pond.pill.y);
  await g.page.waitForFunction(() => window.__map.state === 'walking', null, { timeout: T });
  await g.wait(700);
  await g.shot('map-4-walking');
  const k0 = (await g.eval(() => window.__map)).kid;
  await g.tap(360, 300); // skip the walk
  await g.waitForScene('pond', T);
  await idle('pond');
  console.log('✓ pond → kid walked from', k0, '→ pond lobby');
  const sk = (await g.eval(() => window.__pond)).pos.skating;
  assert.ok(sk, 'pond lobby has the skating spot');
  await g.tap(sk.x, sk.y);
  await g.waitForScene('chore:skating', T);
  await idle('chore:skating');
  await g.wait(1500);
  await g.eval(() => window.__skating.finishNow());
  await g.page.waitForFunction(() => window.__skating.done, null, { timeout: T });
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:skating').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: T });
  const H = await g.eval(() => window.__game.scale.height);
  await g.tap(360, H / 2 + 190);
  await g.waitForScene('pond', T);
  await idle('pond');
  await g.tap(74, 74); // ← pond → map
  await g.waitForScene('map', T);
  await idle('map');
  m = await g.eval(() => window.__map);
  assert.equal(m.at, 'pond', 'returned to the map at the pond');
  let save = await g.save();
  assert.equal(save.chores.skating.timesDone, 1, 'skating saved');
  await g.wait(1200);
  await g.shot('map-5-back-at-pond');
  console.log('✓ skating complete → back to the pond lobby → ← → MAP at the pond, ★', save.chores.skating.bestStars);
  const pillTxt = await g.eval(() => window.__game.scene.getScene('map').children.list
    .filter((o) => o.type === 'Container').flatMap((c) => c.list).filter((o) => o.type === 'Text').map((t) => t.text));
  // the pond pill shows ✓ only when ALL pond chores are done today (several chores now), so no assertion here
  void pillTxt;

  // ── home → hub
  const home = m.spots.find((s) => s.id === 'home');
  await g.page.waitForFunction(() => window.__map.state === 'idle', null, { timeout: T });
  for (let i = 0; i < 3; i++) { // headless under load can swallow a tap: retry
    await g.tap(home.pill.x, home.pill.y);
    const ok = await g.page.waitForFunction(() => window.__map.state === 'walking' || window.__map.state === 'leaving', null, { timeout: 15000 }).then(() => true, () => false);
    if (ok) break;
  }
  await g.tap(360, 300); // skip the walk home (slow under load)
  await g.waitForScene('hub', T);
  await idle('hub');
  save = await g.save();
  console.log('✓ «Дом» → hub; stars =', save.stars);

  // ← back button on the map goes to the hub too
  await g.tap(sign.x, sign.y);
  await g.waitForScene('map', T);
  await idle('map');
  await g.tap(74, 74);
  await g.waitForScene('hub', T);
  console.log('✓ map ← back → hub');

  assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log('✓ map e2e passed');
} finally {
  await h.close();
}
