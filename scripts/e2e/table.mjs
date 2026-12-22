// Scripted play-through of the festive table chore. Run: node scripts/e2e/table.mjs
// One part only: `node scripts/e2e/table.mjs first` or `… big`.
// Run 1: first play (6 seats, nothing cooked, every wish granted). Run 2: third play (8 seats, real dishes, sloppy on purpose, bell rings early).
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const today = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };

async function play(g, tag, { seats, sloppy }) {
  const info = () => g.eval(() => JSON.parse(JSON.stringify(window.__table)));
  const waitStep = async (...s) => { await g.page.waitForFunction((k) => k.includes(window.__tableStep), s, { timeout: 150000 }); await g.wait(320); return info(); };
  const put = async (it) => { await g.drag([[it.x, it.y], [it.to.x, it.to.y + 30]], 8, 3); await g.wait(120); };

  let d = await waitStep('extend');
  await g.shot(`table-${tag}-1-start`);
  await g.drag([[360, d.edge + 10], [360, d.edge + d.pull + 60]], 16, 14);
  d = await waitStep('chairs');
  assert.equal(d.seats.length, seats);
  if (tag === 'first') { // wrong chair → comes back with a hint
    await put({ ...d.items[1], to: d.items[0].to });
    assert.equal((await info()).slips, 1);
    await g.wait(300);
  }
  for (const it of d.items) await put(it);
  d = await waitStep('seats');
  await g.shot(`table-${tag}-2-seats`);

  for (let n = 0; n < seats; n++) {
    d = await waitStep('seats');
    const s = d.seats.find((q) => !q.set);
    await g.tap(s.x, s.y);
    d = await waitStep('place');
    if (s.left && !sloppy) { // left-handed guest: mirror the place
      const b = await g.eval(() => window.__game.scale.height);
      const sc = d.items.find((i) => i.kind === 'fork');
      await put({ ...sc, to: { x: 720 - sc.to.x, y: sc.to.y } });
      assert.ok((await info()).seats[d.current].mirror, 'mirrored ' + b);
      d = await info();
    }
    if (tag === 'first' && n === 1) {
      const w = d.items.find((i) => i.kind === 'knife'), f = d.items.find((i) => i.at === 'fork') ?? d.items.find((i) => i.kind === 'fork');
      const before = d.slips;
      await put({ ...w, to: { x: f.at ? f.x : f.to.x, y: f.to.y } }); // knife on the fork side → refused
      assert.equal((await info()).slips, before + 1);
      await g.wait(300);
    }
    for (const it of d.items.filter((i) => i.at === null && (sloppy && n % 3 === 0 ? !i.want || !d.items.some((o) => o !== i && !o.want && o.to.x === i.to.x) : i.want))) await put(it);
    d = await info();
    const kn = d.items.find((i) => i.kind === 'knife');
    if (kn.flip && !sloppy) { await g.tap(kn.x, kn.y + 40); await g.wait(150); assert.equal((await info()).items.find((i) => i.kind === 'knife').flip, false); }
    if (n < 2) await g.shot(`table-${tag}-3-place${n}`);
    assert.ok(d.ready, `seat ${n} ${s.id} ready`);
    await g.tap(d.ready.x, d.ready.y);
    d = await waitStep('fold');
    if (s.fold && !sloppy) { const b = d.foldBtns.find((q) => q.f === s.fold); await g.tap(b.x, b.y); d = await info(); }
    if (n < 3 && tag === 'first') await g.shot(`table-${tag}-4-fold-${d.foldType}`);
    for (const m of d.moves) {
      const L = 140, { x, y } = d.center;
      await g.drag([[x - m.x * L, y - m.y * L], [x + m.x * L, y + m.y * L]], 8, 5);
    }
  }
  d = await waitStep('dishes');
  assert.ok(d.solvable, 'dish puzzle is solvable');
  assert.equal(d.items.length, 9);
  if (sloppy) { // everything in reading order; the fish goes to the cat
    const all = d.items.map((i) => i.to);
    d.items.forEach((it, i) => { it.to = all[i]; });
  }
  for (const it of d.items) await put(it);
  await g.wait(300);
  d = await info();
  if (!sloppy) assert.ok(d.judge.balanced && d.judge.catOk && d.judge.near.every(Boolean), JSON.stringify(d.judge));
  await g.shot(`table-${tag}-5-dishes`);
  await g.tap(d.ready.x, d.ready.y);
  d = await waitStep('candles');
  for (const c of d.candles) { await g.tap(c.x, c.y); await g.wait(120); }
  await waitStep('pour');
  const [px, py] = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left + c.width / 2, c.top + c.height * 0.56]; });
  await g.page.mouse.move(px, py);
  await g.page.mouse.down();
  await g.page.waitForFunction(() => { const q = JSON.parse(JSON.stringify(window.__table)).glass; return q.level >= 0.58 || q.done; }, null, { timeout: 150000, polling: 30 });
  await g.shot(`table-${tag}-6-toast`);
  await g.page.mouse.up();
  await waitStep('arrive');
  await g.page.waitForFunction(() => JSON.parse(JSON.stringify(window.__table)).happy >= 1, null, { timeout: 150000 });
  await g.wait(250);
  await g.shot(`table-${tag}-7-guests`);
  d = await waitStep('done');
  await g.wait(2600);
  await g.shot(`table-${tag}-8-result`);
  const Hh = await g.eval(() => window.__game.scale.height);
  for (let i = 0; i < 30 && !(await g.eval(() => window.__sceneReady === 'hub')); i++) { await g.tap(360, Hh / 2 + 190); await g.wait(1200); }
  await g.waitForScene('hub', 30000);
  return d;
}

const only = process.argv[2];
let save;
const h = await startHarness();
try {
  if (only !== 'big') {
  const g = await h.open('chore:table', { time: '22:00', lang: 'ru', tableTime: '3000', tableFast: '1' });
  const d1 = await play(g, 'first', { seats: 6 });
  save = await g.save();
  assert.equal(d1.happy, 6);
  assert.equal(save.chores.table.timesDone, 1);
  assert.equal(save.chores.table.bestStars, 3);
  assert.deepEqual(save.chores.table.state.dishes, []);
  console.log('✓ table (first play): stars', save.chores.table.bestStars, 'slips', d1.slips, 'seconds left', Math.round(d1.left));
  }

  if (only !== 'first') {
  // third play with an OLD-format table state + today's dishes
  const g = await h.open('chore:table', { time: '12:00' }); // only to seed the save
  await g.eval((day) => {
    const s = JSON.parse(localStorage.getItem('cozy-ny.save'));
    for (const id of ['olivier', 'shuba', 'mandarins', 'pelmeni', 'pryaniki']) s.chores[id] = { bestStars: 2, timesDone: 1, doneOnDay: day };
    s.chores.pryaniki.state = { day, cookies: [{ s: 'star', b: 90, i: [], sp: [], d: [], f: 0 }, { s: 'fir', b: 90, i: [], sp: [], d: [], f: 2 }, { s: 'house', b: 90, i: [], sp: [], d: [], f: 1 }] };
    s.chores.table = { bestStars: 2, timesDone: 2, doneOnDay: '2025-12-30', state: { servedOn: '2025-12-30', dishes: ['olivier'] } };
    localStorage.setItem('cozy-ny.save', JSON.stringify(s));
  }, today());
  await g.page.close();
  const g2 = await h.open('chore:table', { time: '12:00', lang: 'en', reset: '0', tableFast: '1', tableTime: '5' });
  const d2 = await play(g2, 'big', { seats: 8, sloppy: true });
  save = await g2.save();
  assert.equal(d2.run, 2);
  assert.ok(d2.happy < 8 && d2.left < 0);
  assert.equal(save.chores.table.timesDone, 3);
  assert.deepEqual(save.chores.table.state.dishes, ['olivier', 'shuba', 'pelmeni', 'mandarins', 'pryaniki']);
  console.log('✓ table (8 seats, sloppy): stars', save.chores.table.dayStars, 'happy', d2.happy, 'of 8');
  }
} finally {
  await h.close();
}
