// FAIR LOBBY. Run: node scripts/e2e/fair.mjs [--lang en] [--time 22:00]
//   map (?fairAll=1) → «Ярмарка» → the lights wake (first visit: whole opening) → all six places → walk, drag, poke everything that answers a finger →
//   existing fair chores open and come back to their place → ← and History back → map, textures freed → second visit: tap skips the opening.
//   Then ?fairDemo=1 and broken saved data at ?quality=2. Without the preview flag the map says «скоро» exactly while there is no fair chore.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const T = 60000, h = await startHarness(), ALL = ['glass', 'puppets', 'organ', 'moroz', 'carousel', 'fireworks'];
try {
  const g = await h.open('map', { time: arg('time', '22:00'), lang: arg('lang', 'ru'), fairAll: '1' });
  const idle = (key) => g.page.waitForFunction((k) => { const s = window.__game.scene.getScene(k); return window.__sceneReady === k && s && s.scene.isActive() && !s.cameras.main.fadeEffect.isRunning; }, key, { timeout: T });
  const F = () => g.eval(() => ({ ...window.__fair, pos: window.__fair.pos, pokes: window.__fair.pokes, at: window.__fair.at, awake: window.__fair.awake }));
  const awake = () => g.page.waitForFunction(() => window.__fair.awake, null, { timeout: T });
  const texKeys = () => g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('fair.')).length);
  const enter = async () => {
    await idle('map'); const s = (await g.eval(() => window.__map)).spots.find((q) => q.id === 'fair'); assert.equal(s.soon, false, 'fair is open'); await g.tap(s.pill.x, s.pill.y);
    await g.page.waitForFunction(() => ['walking', 'leaving'].includes(window.__map.state), null, { timeout: T }); await g.tap(360, 300); await g.waitForScene('fair', T); await idle('fair');
  };
  await enter(); assert.equal((await F()).awake, false, 'arrives in blue dusk'); await g.shot('fair-0-asleep'); await awake(); await g.wait(1200); await g.shot('fair-1-lobby');
  let f = await F(); for (const id of ALL) assert.ok(f.spots.includes(id) && f.pos[id], 'spot ' + id); console.log('✓ map → fair, the lights woke; places:', f.spots.join(','));

  await g.tap(560, f.H * 0.795); await g.page.waitForFunction((a) => window.__fair.at > a + 60 && !window.__fair.walking, f.at, { timeout: T });
  const a0 = (await F()).at; await g.drag([[600, f.H * 0.86], [200, f.H * 0.86]]); assert.ok((await F()).at > a0 + 200, 'drag looks around'); console.log('✓ walk, drag');

  for (const [name, x] of [['bublik', 450], ['furnace', 60], ['petrushka', 800], ['cat', 1090], ['bell', 1850], ['tea', 2030], ['wheel', 3115], ['ded', 1385], ['sneg', 1385], ['verse', 1385], ['skate', 1385], ['fir', 1385]]) {
    await g.eval((q) => window.__fair.show(q), x); await g.wait(450); await g.eval((q) => window.__fair.show(q), x); await g.wait(120); const p = (await F()).pokes[name]; assert.ok(p.x > 0 && p.x < 720, `${name} on screen (${p.x})`); await g.tap(p.x, p.y); assert.equal(await g.eval(() => window.__fair.poked), name, `${name} answers`); await g.wait(name === 'ded' ? 700 : 60); if (name === 'ded' || name === 'verse') await g.shot('fair-2-' + name);
  }
  await g.eval(() => window.__fair.dog()); await g.wait(900); await g.shot('fair-2-dog'); console.log('✓ bublik, furnace, Petrushka, cat, bell, tea, wheel, Ded Moroz, Snegurochka, verse, skaters, fir, dog');

  const real = await g.eval(() => Object.keys(window.__game.scene.keys).filter((k) => k.startsWith('chore:')).map((k) => k.slice(6)).filter((id) => window.__fair.spots.includes(id)));
  for (const id of real) {
    await g.eval((i) => window.__fair.show(i), id); await g.wait(200); const p = (await F()).pos[id]; await g.tap(p.x, p.y); await g.waitForScene('chore:' + id, T); await idle('chore:' + id);
    for (let i = 0; i < 40 && await g.eval(() => window.__sceneReady !== 'fair'); i++) { await g.eval((i) => { const s = window.__game.scene.getScene('chore:' + i); if (s.scene.isActive()) s.exitToHub(); }, id); await g.wait(700); } await g.waitForScene('fair', T); /* ← does nothing while a game is still loading: press again */ await idle('fair'); f = await F(); assert.ok(f.awake && f.pos[id].x > 0 && f.pos[id].x < 720, 'back at ' + id); console.log('✓ chore', id, '↔ fair');
  }

  assert.ok((await texKeys()) > 20, 'lobby textures live'); await g.tap(74, 74); await g.waitForScene('map', T); await idle('map');
  assert.equal((await g.eval(() => window.__map)).at, 'fair', 'map at the fair'); assert.equal(await texKeys(), 0, 'every fair texture freed');
  await enter(); await g.tap(360, 500); await g.page.waitForFunction(() => window.__fair.awake, null, { timeout: 2500 }); await g.wait(500); await g.page.goBack(); await g.waitForScene('map', T); await idle('map'); assert.equal(await texKeys(), 0, 'freed again'); console.log('✓ ← and History back → map; opening skipped by a tap; textures freed'); await g.page.close();

  const d = await h.open('fair', { time: '17:00', fairAll: '1', fairDemo: '1', fairOpen: '0' }); await d.eval(() => window.__fair.shell()); await d.wait(1100); await d.shot('fair-3-demo'); await d.page.close();
  const w = await h.open('hub', { time: '12:00' }); await w.eval(() => { const k = 'cozy-ny.save', s = JSON.parse(localStorage.getItem(k) ?? '{}'); s.chores = { glass: { bestStars: 1, timesDone: 1, state: { fair: { ornaments: [{ s: 'ball', c: 255 }, 7, null] } } }, organ: { bestStars: 1, timesDone: 1, state: 'broken' }, moroz: { bestStars: 1, timesDone: 1, state: { fair: { windows: 3 } } } }; localStorage.setItem(k, JSON.stringify(s)); });
  await w.page.goto(w.page.url().replace('scene=hub', 'scene=fair').replace('reset=1', 'fairAll=1&quality=2')); await w.waitForScene('fair', T); const l = await w.eval(() => window.__fair.living); assert.equal(l.glass.ornaments.length, 1); assert.equal(l.organ.tune, null); assert.equal(l.moroz.windows, 3); await w.wait(1500); await w.shot('fair-4-low'); await w.page.close(); console.log('✓ living fair: demo, saved and broken data');

  const q = await h.open('map', { time: '12:00' }), s = (await q.eval(() => window.__map)).spots.find((z) => z.id === 'fair'); assert.equal(s.soon, s.chores.length === 0, '«скоро» only while there are no fair chores');
  assert.equal([...g.errors, ...d.errors, ...w.errors, ...q.errors].length, 0, [...g.errors, ...d.errors, ...w.errors, ...q.errors].join('\n')); console.log('✓ fair e2e passed');
} finally { await h.close(); }
