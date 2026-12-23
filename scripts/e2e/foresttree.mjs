// Scripted run of THE FORESTER'S TREE (forest): glade → saw → haul → yard → result card → forest lobby. Run:
//   node scripts/e2e/foresttree.mjs [--lang en] [--time 22:00] [--seed 7] [--way steep|long] [--wish mum] [--level 0..6] [--side good|bad] [--bad] [--rare] [--short] [--full] [--tag -x]
// Uses ?ftFast=1&ftSeed=7 (few strokes, short road) unless --full (real length, prints how long each stage takes). --bad = pushes the saw and never brakes. --short = 393×659 screen.
// Polls window.__foresttree (see each stage file for its fields).
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; }, has = (k) => process.argv.includes(`--${k}`);
const way = arg('way', 'steep'), side = arg('side', 'good'), tag = arg('tag', ''), full = has('full'), bad = has('bad');
const h = await startHarness({ safari: has('short') });
try {
  const params = { time: arg('time', '22:00'), lang: arg('lang', 'ru'), ftSeed: arg('seed', '7') };
  if (!full) params.ftFast = '1'; if (has('rare')) params.ftRare = '1'; for (const [k, v] of [['wish', 'ftWish'], ['level', 'ftLevel']]) if (arg(k)) params[v] = arg(k);
  const g = await h.open('chore:foresttree', params), T0 = Date.now();
  const S = () => g.eval(() => ({ ...window.__foresttree })), shot = (n) => g.shot(`foresttree${tag}-${n}`);
  const box = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return [c.left, c.top, c.width / window.__game.scale.width]; });
  const move = (x, y) => g.page.mouse.move(box[0] + x * box[2], box[1] + y * box[2]), down = () => g.page.mouse.down(), up = () => g.page.mouse.up();
  const until = async (fn, what, ms = 60000) => { const t = Date.now(); let s; while (!fn((s = await S()))) { if (Date.now() - t > ms) throw new Error(`timeout: ${what} ${JSON.stringify(s)}`); await g.wait(25); } return s; };
  const lap = (n) => console.log(`${n}: ${((Date.now() - T0) / 1000).toFixed(1)}s`);

  // 1. the glade: shake two trees, greet a guest, take the right one
  let s = await S(); assert.equal(s.stage, 'glade'); await g.wait(full ? 1200 : 700); await shot('1-permit'); await g.tap(s.goBtn.x, s.goBtn.y); await g.wait(600);
  const shake = async (i) => {
    await g.eval((n) => window.__foresttree.show(n), i); await g.wait(300); await until((q) => !q.busy && q.cur === i, 'walk');
    for (let k = 0; k < 8; k++) { const q = (await S()).trees[i]; if (!q.left) break; await g.drag([[q.x - 60, q.y], [q.x + 60, q.y], [q.x - 60, q.y]], 14, 7); await g.wait(120); }
    assert.equal((await S()).trees[i].left, 0, `snow is off tree ${i}`); await g.wait(500);
  };
  const guest = s.trees.findIndex((t) => t.guest), order = full ? s.trees.map((_, i) => i).filter((i) => i !== s.right) : [guest];
  for (const i of order) { await shake(i); const q = (await S()).trees[i]; if (q.guest) { await g.wait(400); await g.tap(q.heart.x, q.heart.y); await g.wait(1100); await shot('1-guest'); assert.ok((await S()).trees[i].known, 'the guest showed up'); await g.wait(1300); } }
  await shake(s.right); await shot('1-tree'); s = await S(); assert.equal(s.trees[s.right].m.n, 3, 'the right tree fits the wish'); await g.wait(600); await g.tap(s.cut.x, s.cut.y);
  s = await until((q) => q.stage === 'saw', 'saw'); lap('glade'); await g.wait(700); await shot('2-side');

  // 2. notch, saw in turns, rock, fall, rope
  const soft = ['drift', 'lunch'].includes(s.zones.l) === (side === 'good') ? 100 : 620;
  for (let i = 0; i < 6 && (await S()).ph === 'pick'; i++) { await g.tap(soft, s.H * 0.6); await g.wait(500); }
  let n = 0, jams = 0; const Y = s.H * 0.7, t1 = Date.now();
  while (['pick', 'saw', 'jam', 'wedge'].includes((s = await S()).ph)) {
    if (Date.now() - t1 > 120000) throw new Error('saw timeout ' + JSON.stringify(s));
    if (s.blind) { await g.tap(s.pos.fo.x, s.pos.fo.y); await g.wait(60); continue; }
    if (s.ph === 'wedge') { await shot('2-wedge'); await g.tap(360, s.H * 0.6); await g.wait(220); continue; }
    if (s.ph === 'jam') { if (!jams++) await shot('2-jam'); await g.wait(120); continue; }
    if (s.ph === 'saw' && s.mine) { const k = bad && n % 4 === 2 ? -1 : 1; n++; await move(k > 0 ? 450 : 300, Y); await down(); for (let i = 1; i <= 10; i++) { await move((k > 0 ? 450 : 300) - k * i * 17, Y); await g.wait(18); } if (n === 3) await shot('2-saw'); await up(); } else await g.wait(12);
  }
  lap(`sawed (${s.good}/${s.strokes} in rhythm, jams ${jams})`);
  while ((s = await S()).ph === 'rock') { if (s.vth >= 0) { await move(360 - s.dir * 120, Y); await down(); for (let i = 1; i <= 8; i++) { await move(360 - s.dir * 120 + s.dir * i * 32, Y); await g.wait(12); } await up(); } await g.wait(50); }
  await until((q) => q.theta > 60, 'fall'); await shot('2-fall'); await until((q) => q.ph === 'rings', 'rings'); await g.wait(900); await shot('2-rings');
  await until((q) => q.ph === 'tie', 'tie'); await g.wait(900); for (let i = 0; i < 6 && (s = await S()).ph === 'tie'; i++) { await g.circle(s.pos.tree.x, s.pos.tree.y, 120, 2, 18); await g.wait(200); }
  s = await until((q) => q.ph === 'way', 'way'); await g.wait(1100); await shot('2-way'); await g.tap(360, s.wayY[way]);
  s = await until((q) => q.stage === 'haul', 'haul'); lap('saw stage');

  // 3. one thumb home
  assert.equal(s.way, way); await move(200, s.H * 0.6); let dn = false, mid = false; const t2 = Date.now(); let L = s;
  while ((s = await S()).stage === 'haul') {
    if (Date.now() - t2 > 150000) throw new Error('haul timeout ' + JSON.stringify(s)); L = s; let want = true; const q = s.next;
    if (!bad) { if (q && ['snag', 'bump'].includes(q.kind) && q.d < 380 && s.v > 270) want = false; if (q?.kind === 'moose' && q.d < 600 && q.d > 0) want = s.v < 30 && q.d > 480; if (s.v > 470) want = false; }
    if (want !== dn) { dn = want; await (want ? down() : up()); } if (!mid && s.x > s.END * 0.45) { mid = true; await shot('3-haul'); } await g.wait(12);
  }
  if (dn) await up(); lap(`haul (${L.t.toFixed(0)}s, boughs ${(L.cond * 100).toFixed(0)}%, pie ${(L.pie * 100).toFixed(0)}%, cones ${L.cones}/${L.coneMax})`);

  // 4. the yard
  assert.equal(s.stage, 'yard'); await g.wait(500);
  while ((s = await S()).ph === 'raise') await g.drag([[360, s.H * 0.75], [360, s.H * 0.5]], 10, 10);
  s = await until((q) => q.ph === 'verdict', 'verdict'); await g.wait(1700); await shot('4-verdict'); s = await until((q) => q.ph === 'lights', 'lights'); await g.wait(700);
  for (let k = 0; k < 4 && (await S()).ph === 'lights'; k++) await g.drag(s.lamps.map((l) => [l.x, l.y]), 6, 8); assert.equal((await S()).lit, s.lamps.length, 'all lanterns lit');
  await g.wait(full ? 4500 : 1900); await shot('4-lights'); await g.wait(900); await g.tap(s.btn.x, s.btn.y); s = await until((q) => q.ph === 'album', 'album'); await g.wait(1300); await shot('4-album'); lap(`yard (quality ${s.quality.toFixed(2)})`); await g.tap(s.btn.x, s.btn.y);
  await g.page.waitForFunction(() => window.__game.scene.getScene('chore:foresttree').children.list.some((o) => o.depth === 3001 && o.alpha > 0.99), null, { timeout: 30000 }); await g.wait(1500); await shot('5-result');
  await g.tap(360, s.H / 2 + 190); await g.page.waitForFunction(() => window.__sceneReady === 'forest', null, { timeout: 60000 }); await g.wait(800); await shot('6-lobby');
  const c = (await g.save()).chores.foresttree, left = await g.eval(() => window.__game.textures.getTextureKeys().filter((k) => k.startsWith('foresttree.')));
  assert.equal(c.timesDone, 1); assert.ok(c.bestStars >= (bad ? 1 : 2), 'stars'); assert.equal(c.state.trees.length, 1); assert.equal(Object.keys(c.state.seen).length, 1); assert.deepEqual(left, [], 'textures freed'); assert.equal(g.errors.length, 0, g.errors.join('\n'));
  console.log(`✓ foresttree: ${c.bestStars}★ best ${JSON.stringify(c.state.best)} finds ${JSON.stringify(c.state.finds)}`);
} finally { await h.close(); }
