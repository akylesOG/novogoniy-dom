// World perf + sanity check. Run: node scripts/e2e/world.mjs
// Opens 'start' at 22:00 (night: aurora, stars, village lights, snow) and at 22:00 with a forced blizzard,
// measures fps (window.__game.loop.actualFps) and live particle count over 3 s, asserts no page errors.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const h = await startHarness();
// Other work may trigger a Vite full reload of the dev page; always wait until the game is back.
const ready = (g) => g.page.waitForFunction(() => window.__game && window.__world && window.__sceneReady === 'start', null, { timeout: 30000 });
async function ev(g, fn, arg) {
  for (let attempt = 0; ; attempt++) {
    try { await ready(g); return await g.eval(fn, arg); } catch (e) {
      if (attempt >= 4 || !/context was destroyed|navigation|undefined/.test(e.message)) throw e;
      await g.wait(1000);
    }
  }
}

async function measure(label, params, maxParticles, keep = false) {
  const g = await h.open('start', { time: '22:00', ...params });
  await g.wait(1500);
  const samples = [];
  for (let i = 0; i < 6; i++) {
    samples.push(await ev(g, () => ({
      fps: window.__game.loop.actualFps,
      ...window.__world.stats(),
    })));
    await g.wait(500);
  }
  const fps = samples[samples.length - 1].fps; // Phaser's smoothed estimate after ~4.5 s
  const raf = await ev(g, () => new Promise((res) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 < 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
  const maxP = Math.max(...samples.map((s) => s.particles));
  const avgP = Math.round(samples.reduce((n, s) => n + s.particles, 0) / samples.length);
  const last = samples[samples.length - 1];
  console.log(`${label}: actualFps ≈ ${fps.toFixed(1)}, raw rAF ${raf}/s (headless software GL, machine-load dependent) · particles avg ${avgP}, max ${maxP} · weather=${last.weather} phase=${last.phase}`);
  try { await g.shot(`world-${label}`); } catch (e) { console.warn(`  (screenshot skipped: ${e.message.split('\n')[0]})`); }
  assert.equal(last.backdrops, 1, 'exactly one live backdrop');
  assert.equal(last.phase, 'night');
  assert.ok(maxP > 20, 'snow is falling');
  assert.ok(maxP < maxParticles, `particle budget (${maxP} < ${maxParticles})`);
  assert.equal(g.errors.length, 0, 'no page errors: ' + g.errors.join('; '));
  if (!keep) await g.page.close();
  return g;
}

try {
  await measure('night-calm', { weather: 'calm' }, 250);
  await measure('night-snow', { weather: 'snow' }, 300);
  const g = await measure('night-blizzard', { weather: 'blizzard' }, 450, true);
  // phase cross-fade (normally triggered by the 30 s clock check)
  await ev(g, () => window.__world.setPhase('dusk', 300));
  await g.page.waitForFunction(() => window.__game.scene.getScene('start').children.list.some((o) => o.depth === -1000 && o.texture?.key?.startsWith('world.sky.dusk')), null, { timeout: 30000 });
  assert.equal((await ev(g, () => window.__world.stats())).phase, 'dusk');
  try { await g.shot('world-crossfade-dusk'); } catch { /* busy machine */ }
  // scene restart must not leak backdrops / emitters
  await ev(g, () => window.__game.scene.getScene('start').scene.restart());
  await g.wait(1200);
  const s = await ev(g, () => window.__world.stats());
  assert.equal(s.backdrops, 1, 'backdrop cleaned up on restart');
  console.log('✓ world: ok');
} finally {
  await h.close();
}
