// «Горный приют», the paths a normal night does not take: inviting a guest by telephone onto a told night, and calling the blankets back from the shelf.
//   node scripts/e2e/hut-extras.mjs
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';
const h = await startHarness();
try {
  // ── telephone: Granny is invited onto night 2, where she would not come by herself
  let g = await h.open('chore:hut', { lang: 'ru', time: '22:00', hutUp: 'phone,plaid' });
  const S = () => g.eval(() => { const a = window.__hut; return a ? { ready: a.ready, mode: a.mode, home: a.home, who: a.who, n: a.night } : null; });
  const until = async (p, what, ms = 30000) => { const t = Date.now(); for (;;) { const s = await S().catch(() => null); if (s && p(s)) return s; if (Date.now() - t > ms) throw new Error('timeout: ' + what + ' ' + JSON.stringify(s)); await g.wait(80); } };
  await until((s) => s.mode === 'home' && s.ready && s.home?.btn.go, 'evening');
  const url = await g.eval(() => { const s = JSON.parse(localStorage.getItem('cozy-ny.save')); s.chores.hut = { ...(s.chores.hut ?? {}), state: { n: 1, met: { granny: 1, pasha: 1 }, up: ['phone', 'plaid'] } }; localStorage.setItem('cozy-ny.save', JSON.stringify(s)); return location.href.replace('reset=1', 'reset=0'); });
  await g.page.goto(url); await g.page.waitForFunction(() => window.__sceneReady === 'chore:hut', null, { timeout: 20000 });
  let s = await until((q) => q.mode === 'home' && q.ready && q.home?.btn.phone, 'evening with a telephone');
  await g.tap(...s.home.btn.phone); await g.wait(500); s = await S(); await g.tap(...s.home.btn['b.granny']); await g.wait(400); s = await S(); assert.ok(s.home.btn.invite, 'invite button'); await g.tap(...s.home.btn.invite); await g.wait(300);
  assert.equal((await g.save()).chores.hut.state.inv, 'granny', 'invited'); await g.shot('hut-x-phone');
  const back = await g.eval(() => { const c = window.__game.scene.getScene('chore:hut'); return [c.rows.left + 46, c.rows.top + 38]; }); await g.tap(...back); await until((q) => !q.home?.book, 'book closed');
  s = await S(); assert.equal(s.home.sel, 1, 'night 2 is chosen'); await g.tap(...s.home.btn.go); s = await until((q) => q.mode === 'night', 'night');
  console.log('night 2 with the telephone:', s.who.join(' ')); assert.ok(s.who.includes('granny'), 'the invited guest comes');
  await g.page.close();

  // ── blankets: give both away, tap the empty shelf, they fly back
  g = await h.open('chore:hut', { lang: 'ru', time: '22:00', hutGo: '0', hutFast: '1' });
  const P = (x, y) => g.eval(([a, b]) => window.__hut.spot(a, b), [x, y]);
  for (let i = 0; i < 2; i++) {
    s = await until((q) => q.n?.mode === 'knock' && q.n.btn.door, 'knock ' + i); await g.tap(...s.n.btn.door); s = await until((q) => q.n?.gs.length === i + 1 && !q.n.gs[i].fly && q.n.mode !== 'knock', 'guest ' + i, 15000); await g.wait(600); s = await S();
    const q = s.n.gs[i]; await g.drag([[q.x, q.y + 6], [q.x, q.y - 60], await P(i ? 192 : 345, (i ? 852 : 742) - 40)], 16, 10); await g.wait(700);
    s = await S(); const r = s.n.gs[i], t = await P(110, 725); await g.drag([t, [t[0], t[1] - 40], [r.x, r.y + 40]], 16, 10); await g.wait(400);
  }
  s = await S(); assert.equal(s.n.plaids, 0, 'both blankets given'); const t = await P(110, 725); await g.tap(...t); await g.wait(1200); s = await S();
  console.log('blankets back on the shelf:', s.n.plaids); assert.ok(s.n.plaids > 0, 'tapping the empty shelf calls blankets back'); await g.shot('hut-x-plaids');
} finally { await h.close(); }
console.log('OK hut-extras');
