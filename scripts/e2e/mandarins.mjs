// Scripted play-through of the mandarins chore. Run: node scripts/e2e/mandarins.mjs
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
  const g = await h.open('chore:mandarins', { time: '22:00', lang: 'ru' });
  await noHmr(g, 'chore:mandarins');
  const info = () => g.eval(() => JSON.parse(JSON.stringify(window.__mandarins)));
  const waitStep = async (s, timeout = 90000) => {
    await g.page.waitForFunction((k) => window.__mandarinsStep === k, s, { timeout });
    await g.wait(150);
  };

  await waitStep('bag');
  await g.shot('mandarins-1-bag');
  let d = await info();
  await g.tap(d.bag.x, d.bag.y);

  for (let i = 0; i < 5; i++) {
    await waitStep('peel');
    d = await info();
    if (i === 0) await g.shot('mandarins-2-peel');
    if (d.leaf) { await g.shot('mandarins-2b-leaf'); await g.tap(d.leaf.x + 30, d.leaf.y - 14); await g.wait(300); }
    let n = 0;
    while ((d = await info()).step === 'peel' && d.petals.length && n++ < 12) {
      const a = d.petals[0];
      const r0 = d.r * 0.6;
      const sx = d.cx + Math.cos(a) * r0, sy = d.cy + Math.sin(a) * r0;
      await g.drag([[sx, sy], [sx + Math.cos(a) * 60, sy + Math.sin(a) * 60], [sx + Math.cos(a) * 130, sy + Math.sin(a) * 130]], 16, 6);
      if (i === 0 && n === 2) await g.shot('mandarins-3-peeling');
      await g.wait(120);
    }
    await waitStep('split');
    if (i === 0) await g.shot('mandarins-4-split');
    d = await info();
    await g.drag([[d.cx, d.cy], [d.cx - 90, d.cy], [d.cx + 90, d.cy]], 16, 8);
    if (i === 0) { await g.wait(500); await g.shot('mandarins-5-fan'); }
  }

  await waitStep('arrange');
  await g.shot('mandarins-6-arrange');
  d = await info();
  for (let k = 0; k < d.segs.length; k++) {
    const cur = await info();
    const gh = cur.ghosts.find((q) => !q.taken);
    const s = d.segs[k];
    await g.drag([[s.x, s.y], [(s.x + gh.x) / 2, (s.y + gh.y + 30) / 2], [gh.x, gh.y + 30]], 16, 8);
    await g.wait(200);
    if (k === 3) await g.shot('mandarins-7-arranging');
  }

  await waitStep('radiator');
  await g.shot('mandarins-8-radiator');
  d = await info();
  await g.drag([[d.pile.x, d.pile.y], [d.pile.x - 200, d.pile.y - 50], [d.radiator.x, d.radiator.y + 30]], 16, 10);
  await waitStep('done');
  await g.wait(800);
  await g.shot('mandarins-9-scent');
  await g.wait(3000);
  await g.shot('mandarins-10-result');
  await toHub(g);
  await g.wait(1200);
  await g.shot('mandarins-11-hub');
  const save = await g.save();
  assert.equal(save.chores.mandarins.timesDone, 1);
  assert.ok(save.stars >= 1);
  console.log('✓ mandarins: completed, stars =', save.stars, 'state =', JSON.stringify(save.chores.mandarins.state), 'info', JSON.stringify({ tears: d.tears, neat: d.neat, mis: d.misdrops }));
} finally {
  await h.close();
}
