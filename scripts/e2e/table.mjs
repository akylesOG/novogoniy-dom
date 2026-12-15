// Scripted play-through of the festive table chore. Run: node scripts/e2e/table.mjs
// Run 1: no dishes cooked today (dashed outlines). Run 2: save seeded with olivier/shuba/mandarins done today.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

// Other agents edit files while we run → Vite HMR would full-reload the page mid-test. Stub the HMR client.
const HMR_STUB = 'export const createHotContext=()=>({accept(){},dispose(){},prune(){},invalidate(){},on(){},off(){},send(){},data:{}});export const updateStyle=()=>{};export const removeStyle=()=>{};export const injectQuery=(u)=>u;';
async function noHmr(g, scene) {
  await g.page.route('**/@vite/client', (r) => r.fulfill({ contentType: 'application/javascript', body: HMR_STUB }));
  await g.page.reload();
  await g.page.waitForFunction((k) => window.__sceneReady === k, scene, { timeout: 30000 });
  await g.wait(500);
}

const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

async function play(g, tag, expectDishes) {
  const info = () => g.eval(() => JSON.parse(JSON.stringify(window.__table)));
  const waitStep = async (s, timeout = 90000) => { await g.page.waitForFunction((k) => window.__tableStep === k, s, { timeout }); await g.wait(150); };
  const css = async (x, y) => g.eval(([gx, gy]) => { const c = window.__game.canvas.getBoundingClientRect(); const s = c.width / window.__game.scale.width; return [c.left + gx * s, c.top + gy * s]; }, [x, y]);

  let shotN = 0;
  await waitStep('place');
  await g.shot(`table-${tag}-1-start`);
  for (let batch = 0; batch < 8; batch++) {
    await g.page.waitForFunction(() => window.__tableStep !== 'busy', null, { timeout: 90000 });
    await g.wait(200);
    const d = await info();
    if (d.step !== 'place') break;
    for (const it of d.items) {
      const gh = (await info()).ghosts.find((q) => q.kind === it.kind && !q.taken && !q.missing);
      assert.ok(gh, 'ghost for ' + it.kind);
      await g.drag([[it.x, it.y], [(it.x + gh.x) / 2, (it.y + gh.y) / 2 + 30], [gh.x, gh.y + 30]], 16, 8);
      await g.wait(250);
    }
    await g.wait(300);
    await g.shot(`table-${tag}-2-batch${++shotN}`);
  }
  await waitStep('candles');
  let d = await info();
  assert.equal(d.dishes.length, expectDishes);
  for (const c of d.candles) { await g.tap(c.x, c.y); await g.wait(300); }
  await waitStep('pour');
  await g.shot(`table-${tag}-3-candles-lit`);
  d = await info();
  for (let i = 0; i < d.glasses.length; i++) {
    const gl = d.glasses[i];
    const [px, py] = await css(gl.x, gl.y - 20);
    await g.page.mouse.move(px, py);
    await g.page.mouse.down();
    // glass 0: release in the sweet spot; glass 1 in run "plain": keep holding → foam spills over (cute, small quality loss)
    const spill = tag === 'plain' && i === 1;
    if (i === 0) {
      await g.page.waitForFunction((k) => window.__table.glasses[k].level >= 0.12, i, { timeout: 60000, polling: 30 });
      await g.shot(`table-${tag}-4-pouring`);
    }
    await g.page.waitForFunction(([k, sp]) => { const q = window.__table.glasses[k]; return sp ? q.over : q.level >= 0.5; }, [i, spill], { timeout: 60000, polling: 20 });
    await g.page.mouse.up();
    await g.wait(400);
  }
  await waitStep('final');
  await g.wait(1800);
  await g.shot(`table-${tag}-5-final`);
  await waitStep('done');
  await g.wait(3000);
  await g.shot(`table-${tag}-6-result`);
  await toHub(g);
  await g.wait(1200);
  await g.shot(`table-${tag}-7-hub`);
  return info();
}

async function toHub(g) {
  // the result card appears after a short delay; under heavy load keep tapping "Continue" until the hub is up
  const H = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 30; i++) {
    if (await g.eval(() => window.__sceneReady === 'hub')) return;
    await g.tap(360, H / 2 + 190);
    await g.wait(1500);
  }
  await g.waitForScene('hub', 30000);
}

const h = await startHarness();
try {
  // ── run 1: nothing cooked yet
  const g = await h.open('chore:table', { time: '22:00', lang: 'ru' });
  await noHmr(g, 'chore:table');
  const d1 = await play(g, 'plain', 0);
  let save = await g.save();
  assert.equal(save.chores.table.timesDone, 1);
  assert.ok(save.stars >= 1);
  console.log('✓ table (no dishes): stars =', save.stars, 'state =', JSON.stringify(save.chores.table.state), 'misdrops', d1.misdrops);

  // ── run 2: seed olivier / shuba / mandarins as done today, reload WITHOUT reset
  const g2 = await h.open('chore:table', { time: '12:00', lang: 'en' });
  await g2.page.route('**/@vite/client', (r) => r.fulfill({ contentType: 'application/javascript', body: HMR_STUB }));
  await g2.eval((day) => {
    const s = JSON.parse(localStorage.getItem('cozy-ny.save') || '{"version":1}');
    s.chores = s.chores || {};
    for (const id of ['olivier', 'shuba', 'mandarins']) s.chores[id] = { bestStars: 2, timesDone: 1, doneOnDay: day };
    localStorage.setItem('cozy-ny.save', JSON.stringify(s));
  }, today());
  const url = new URL(g2.page.url());
  url.searchParams.set('reset', '0');
  await g2.page.goto(url.toString());
  await g2.page.waitForFunction(() => window.__sceneReady === 'chore:table', null, { timeout: 30000 });
  await g2.wait(500);
  const d2 = await play(g2, 'dishes', 3);
  save = await g2.save();
  assert.equal(save.chores.table.timesDone, 1);
  assert.ok(save.stars >= 1);
  assert.deepEqual(save.chores.table.state.dishes, ['olivier', 'shuba', 'mandarins']);
  console.log('✓ table (all dishes): stars =', save.stars, 'state =', JSON.stringify(save.chores.table.state), 'misdrops', d2.misdrops);
} finally {
  await h.close();
}
