// FOREST LOBBY. Run: node scripts/e2e/forest.mjs [--lang en] [--time 22:00]
//   map (?forestAll=1) → «Лес» → forest lobby with all five spots → tap the path: the kid walks, the camera follows → tap a tree: snow
//   falls → drag looks around → existing spots open their chore → back in the lobby at that spot → ← → map; History back → map too.
//   Without the preview flag the map pill says «скоро» exactly while no forest chore exists. Textures are freed on exit.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const T = 60000, h = await startHarness();
try {
  const g = await h.open('map', { time: arg('time', '22:00'), lang: arg('lang', 'ru'), forestAll: '1' });
  const idle = (key) => g.page.waitForFunction((k) => { const s = window.__game.scene.getScene(k); return window.__sceneReady === k && s && s.scene.isActive() && !s.cameras.main.fadeEffect.isRunning; }, key, { timeout: T });
  const F = () => g.eval(() => ({ ...window.__forest, pos: window.__forest.pos, at: window.__forest.at }));
  const texKeys = () => g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('forest.lobby.')).length);
  const enter = async () => {
    await idle('map');
    const s = (await g.eval(() => window.__map)).spots.find((q) => q.id === 'forest');
    assert.equal(s.soon, false, 'forest is open');
    await g.tap(s.pill.x, s.pill.y);
    await g.page.waitForFunction(() => ['walking', 'leaving'].includes(window.__map.state), null, { timeout: T });
    await g.tap(360, 300);
    await g.waitForScene('forest', T); await idle('forest');
  };
  await enter();
  let f = await F();
  for (const id of ['ski', 'foresttree', 'tracks', 'campfire', 'leshy']) assert.ok(f.spots.includes(id) && f.pos[id], 'spot ' + id);
  console.log('✓ map → forest; spots:', f.spots.join(','));
  await g.shot('forest-1-lobby');

  await g.tap(650, f.H * 0.9);
  await g.page.waitForFunction(() => window.__forest.at > 60 && !window.__forest.walking, null, { timeout: T });
  console.log('✓ tap on the snow → the kid walks and the camera follows');
  const n0 = await g.eval(() => window.__game.scene.getScene('forest').children.list.length);
  await g.tap(500, f.H * 0.35);
  const n1 = await g.eval(() => window.__game.scene.getScene('forest').children.list.length);
  assert.ok(n1 > n0, 'snow falls from a bough');
  await g.wait(450); await g.shot('forest-2-bough');
  const a0 = (await F()).at;
  await g.drag([[600, f.H * 0.88], [200, f.H * 0.88]]);
  assert.ok((await F()).at > a0 + 200, 'drag looks around');
  console.log('✓ bough snow, drag');
  for (const id of ['campfire', 'leshy']) { await g.eval((i) => window.__forest.show(i), id); await g.wait(900); await g.shot(`forest-3-${id}`); }

  // every forest chore that exists: open it, leave with ←, be back at the same spot
  const real = await g.eval(() => window.__game.scene.keys ? Object.keys(window.__game.scene.keys).filter((k) => k.startsWith('chore:')).map((k) => k.slice(6)).filter((id) => window.__forest.spots.includes(id)) : []);
  for (const id of real) {
    await g.eval((i) => window.__forest.show(i), id); await g.wait(200);
    const p = (await F()).pos[id];
    await g.tap(p.x, p.y);
    await g.waitForScene('chore:' + id, T); await idle('chore:' + id);
    await g.eval((i) => window.__game.scene.getScene('chore:' + i).exitToHub(), id);
    await g.waitForScene('forest', T); await idle('forest');
    f = await F(); assert.ok(f.pos[id].x > 0 && f.pos[id].x < 720, 'back at ' + id);
    console.log('✓ chore', id, '↔ forest');
  }

  assert.ok((await texKeys()) > 5, 'lobby textures live');
  await g.tap(74, 74);
  await g.waitForScene('map', T); await idle('map');
  assert.equal((await g.eval(() => window.__map)).at, 'forest', 'map at the forest');
  assert.equal(await texKeys(), 0, 'lobby textures freed');
  await enter();
  await g.page.goBack();
  await g.waitForScene('map', T); await idle('map');
  console.log('✓ ← and History back → map; textures freed');
  await g.page.close();

  const q = await h.open('map', { time: '12:00' });
  const s = (await q.eval(() => window.__map)).spots.find((z) => z.id === 'forest');
  assert.equal(s.soon, s.chores.length === 0, '«скоро» only while there are no forest chores');
  assert.equal([...g.errors, ...q.errors].length, 0, [...g.errors, ...q.errors].join('\n'));
  console.log('✓ forest e2e passed');
} finally { await h.close(); }
