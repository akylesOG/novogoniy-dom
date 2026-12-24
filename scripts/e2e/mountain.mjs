// MOUNTAIN LOBBY. Run: node scripts/e2e/mountain.mjs [--lang en] [--time 22:00]
//   map (?mountainAll=1) → «Гора» → first visit: the long opening → six places → drag, walk, poke what answers a finger → existing mountain chores
//   open and come back to their place → ← and History back → map, textures freed → second visit: a tap skips the opening.
//   Then ?mountainDemo=1 and broken saved data at ?quality=2. Without the preview flag the map says «скоро» exactly while there is no mountain chore.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const T = 60000, h = await startHarness(), ALL = ['cablecar', 'hut', 'icecave', 'leopard', 'balloon', 'aurora'];
try {
  const g = await h.open('map', { time: arg('time', '22:00'), lang: arg('lang', 'ru'), mountainAll: '1' });
  const idle = (key) => g.page.waitForFunction((k) => { const s = window.__game.scene.getScene(k); return window.__sceneReady === k && s && s.scene.isActive() && !s.cameras.main.fadeEffect.isRunning; }, key, { timeout: T });
  const M = () => g.eval(() => ({ ...window.__mountain, pos: window.__mountain.pos, pokes: window.__mountain.pokes, at: window.__mountain.at, awake: window.__mountain.awake }));
  const awake = () => g.page.waitForFunction(() => window.__mountain?.awake, null, { timeout: T });
  const texKeys = () => g.eval(() => window.__game.textures.getTextureKeys().filter((k) => /^(mountain\.|fair\.mt)/.test(k)));
  const enter = async () => {
    await idle('map'); const s = (await g.eval(() => window.__map)).spots.find((q) => q.id === 'mountain'); assert.equal(s.soon, false, 'mountain is open'); await g.tap(s.pill.x, s.pill.y);
    await g.page.waitForFunction(() => ['walking', 'leaving'].includes(window.__map.state), null, { timeout: T }); await g.tap(360, 700); await g.waitForScene('mountain', T); await idle('mountain');
  };
  await enter(); assert.equal((await M()).awake, false, 'the opening plays'); await g.wait(1500); await g.shot('mountain-0-opening'); await awake(); await g.wait(800); await g.shot('mountain-1-foot');
  let m = await M(); for (const id of ALL) assert.ok(m.spots.includes(id) && m.pos[id], 'spot ' + id); console.log('✓ map → mountain, the sky caught fire; places:', m.spots.join(','));

  const a0 = m.at; await g.drag([[60, m.H * 0.45], [60, m.H * 0.8]]); assert.ok((await M()).at < a0 - 150, 'drag climbs'); console.log('✓ drag');
  for (const id of ALL) { await g.eval((i) => window.__mountain.show(i), id); await g.wait(150); const p = (await M()).pos[id]; assert.ok(p.y > 150 && p.y < m.H - 60 && p.x > 40 && p.x < 680, `${id} label on screen (${p.x | 0},${p.y | 0})`); }
  for (const [name, y] of [['lamp1', 2900], ['cabin0', 2900], ['dog', 2500], ['guest0', 2500], ['roof', 2500], ['ibex2', 1700], ['choughs', 1300], ['cairn', 1300], ['snowman', 700], ['star', 0], ['scope', 300], ['bench', 300], ['watchers', 300]]) {
    await g.eval((q) => window.__mountain.show(q), y); await g.wait(120); const p = (await M()).pokes[name]; assert.ok(p.y > 0 && p.y < m.H, `${name} on screen (${p.y})`); await g.tap(p.x, p.y); assert.equal(await g.eval(() => window.__mountain.poked), name, `${name} answers`); await g.wait(60);
  }
  await g.eval(() => window.__mountain.show(0)); await g.wait(100); await g.tap(600, 330); assert.equal(await g.eval(() => window.__mountain.poked), 'sky', 'the sky answers'); console.log('✓ lamps, cabin, dog, guests, roof, ibex, choughs, cairn, snowman, star, telescope, bench, sky');

  const real = await g.eval(() => Object.keys(window.__game.scene.keys).filter((k) => k.startsWith('chore:')).map((k) => k.slice(6)).filter((id) => window.__mountain.spots.includes(id)));
  if (real.length < ALL.length) { const id = ALL.find((q) => !real.includes(q)); await g.eval((i) => window.__mountain.show(i), id === 'cablecar' ? 'cablecar' : id); await g.wait(100); const p = (await M()).pos[id]; await g.tap(p.x, p.y); await g.wait(300); assert.equal(await g.eval(() => window.__sceneReady), 'mountain', 'a place without a game only says «скоро»'); await g.page.waitForFunction(() => !window.__mountain.walking, null, { timeout: T }); }
  // a long walk by the path, finished early by a tap
  await g.eval(() => window.__mountain.show('cablecar')); await g.wait(100);
  for (const id of real) {
    await g.eval((i) => window.__mountain.show(i), id); await g.wait(200); const p = (await M()).pos[id]; await g.tap(p.x, p.y); await g.waitForScene('chore:' + id, T); await idle('chore:' + id);
    for (let i = 0; i < 40 && await g.eval(() => window.__sceneReady !== 'mountain'); i++) { await g.eval((i) => { const s = window.__game.scene.getScene('chore:' + i); if (s.scene.isActive()) s.exitToHub(); }, id); await g.wait(700); } await g.waitForScene('mountain', T); /* ← does nothing while a game is still loading: press again */ await idle('mountain'); await awake(); m = await M(); assert.ok(m.pos[id].y > 100 && m.pos[id].y < m.H, 'back at ' + id); console.log('✓ chore', id, '↔ mountain');
  }

  assert.ok((await texKeys()).length > 15, 'lobby textures live'); await g.tap(74, 74); await g.waitForScene('map', T); await idle('map');
  assert.equal((await g.eval(() => window.__map)).at, 'mountain', 'map at the mountain'); assert.deepEqual(await texKeys(), [], 'every mountain texture freed');
  await enter(); await g.tap(360, 700); await g.page.waitForFunction(() => window.__mountain.awake, null, { timeout: 2500 }); await g.wait(500); await g.page.goBack(); await g.waitForScene('map', T); await idle('map'); assert.deepEqual(await texKeys(), [], 'freed again'); console.log('✓ ← and History back → map; opening skipped by a tap; textures freed'); await g.page.close();

  const d = await h.open('mountain', { time: '17:00', mountainAll: '1', mountainDemo: '1', mountainOpen: '0' }); await d.wait(900); await d.shot('mountain-2-demo'); await d.eval(() => window.__mountain.show('leopard')); await d.wait(600); await d.shot('mountain-3-leopard'); await d.page.close();
  const w = await h.open('hub', { time: '12:00' }); await w.eval(() => { const k = 'cozy-ny.save', s = JSON.parse(localStorage.getItem(k) ?? '{}'); s.chores = { cablecar: { bestStars: 1, timesDone: 1, state: { mountain: { cabins: [{ c: 255, folk: 9 }, 7, null], lights: 'x' } } }, hut: { bestStars: 1, timesDone: 1, state: 'broken' }, leopard: { bestStars: 1, timesDone: 1, state: { mountain: { trust: 0.5 } } } }; localStorage.setItem(k, JSON.stringify(s)); });
  await w.page.goto(w.page.url().replace('scene=hub', 'scene=mountain').replace('reset=1', 'mountainAll=1&mountainOpen=0&quality=2')); await w.waitForScene('mountain', T); const l = await w.eval(() => window.__mountain.living); assert.equal(l.cablecar.cabins.length, 1); assert.equal(l.cablecar.cabins[0].folk, 3); assert.equal(l.hut.guests, 0); assert.equal(l.leopard.trust, 0.5); await w.wait(1200); await w.shot('mountain-4-low'); await w.page.close(); console.log('✓ living mountain: demo, saved and broken data');

  const q = await h.open('map', { time: '12:00' }), s = (await q.eval(() => window.__map)).spots.find((z) => z.id === 'mountain'); assert.equal(s.soon, s.chores.length === 0, '«скоро» only while there are no mountain chores');
  const errs = [...g.errors, ...d.errors, ...w.errors, ...q.errors]; assert.equal(errs.length, 0, errs.join('\n')); console.log('✓ mountain e2e passed');
} finally { await h.close(); }
