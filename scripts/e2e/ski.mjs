// «Лыжня»: trail choice → setup sheet → a run played with REAL taps (rhythm, tuck, hop, snowballs) → result → trail
// choice → leave (stars paid once) → forest lobby. node scripts/e2e/ski.mjs [--lang en] [--full] [--short] [--route ridge]
// Default uses ?skiFast=1 (≈ 45 s trail); --full plays the whole route; --short = small safari viewport.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const has = (k) => process.argv.includes(`--${k}`), arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const route = arg('route', 'birch'), full = has('full'), tag = `ski${has('short') ? '-short' : ''}`;
const h = await startHarness({ safari: has('short') });
try {
  const g = await h.open('chore:ski', { lang: arg('lang', 'ru'), skiSeed: arg('seed', '5'), ...(full ? {} : { skiFast: '1' }) }), { page } = g;
  const S = () => g.eval(() => ({ mode: window.__ski.mode, pos: window.__ski.pos, sheet: window.__ski.sheet, H: window.__ski.H, r: window.__ski.run }));
  const until = async (p, what, ms = 15000) => { const t = Date.now(); for (;;) { const s = await S().catch(() => null); if (s && p(s)) return s; if (Date.now() - t > ms) throw new Error(`timeout: ${what} ${JSON.stringify(s)}`); await g.wait(40); } };
  const k = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return { x: c.left, y: c.top, s: c.width / window.__game.scale.width }; });
  const at = (x, y) => page.mouse.move(k.x + x * k.s, k.y + y * k.s);

  let s = await until((q) => q.mode === 'menu' && q.pos[route], 'trail choice'); await g.wait(500); await g.shot(`${tag}-1-menu`);
  await g.tap(...s.pos[route]); s = await until((q) => q.sheet && q.pos.go, 'setup sheet'); await g.wait(400);
  await g.tap(...s.pos.vaska); await g.shot(`${tag}-2-setup`); await g.tap(...s.pos.go);
  s = await until((q) => q.mode === 'run', 'run'); const Y = s.H * 0.8; await g.wait(300);

  // ── play it: everything goes through the real mouse
  let held = false, shots = 0, pic = 0; await g.eval(() => { let l = performance.now(); window.__fr = []; const f = () => { const n = performance.now(); window.__fr.push(n - l); l = n; requestAnimationFrame(f); }; f(); });
  const tap = async (x, y = Y) => { await at(x, y); await page.mouse.down(); await page.mouse.up(); };
  const t0 = Date.now(), log = []; let lastLog = 0;
  for (;;) {
    s = await S(); const r = s.r; if (s.mode === 'result') break; if (Date.now() - t0 > (full ? 300000 : 140000)) throw new Error('run never ended ' + JSON.stringify(r));
    if (Date.now() - lastLog > 6000) { lastLog = Date.now(); log.push(`${r.t.toFixed(0)}s x${r.x} v${r.v} flow${r.flow.toFixed(2)} breath${r.breath.toFixed(2)} gap${r.gap}`); }
    if (r.state === 'ready') { await tap(180); continue; }
    if (r.state === 'range') {
      if (shots === 0) { await g.wait(700); }
      const aim = () => g.eval(() => { const R = window.__ski.raw, t = R.targets.find((q) => q.up); if (!t || R.shot >= 5) return null; const [x, y] = R.w.toScreen(t.x, t.y); return { dx: x - R.aimIm.x, dy: y - R.aimIm.y }; });
      if (!(await aim())) { await g.wait(60); continue; } let x = 360, y = Y; await at(x, y); await page.mouse.down();
      for (let i = 0; i < 45; i++) { const a = await aim(); if (!a) break; if (i > 14 && Math.hypot(a.dx, a.dy) < 22) break; x += a.dx * 0.25; y += a.dy * 0.25; await at(x, y); await g.wait(24); }
      if (shots === 1) await g.shot(`${tag}-4-range`); await page.mouse.up(); shots++; await g.wait(620); continue;
    }
    if (r.state === 'loop') { await tap(r.side ? 180 : 540); await g.wait(150); continue; }
    if (r.state !== 'ski') { await g.wait(30); continue; }
    const d = (n) => Math.min(9e3, ...r.next.filter((q) => q[0] === n).map((q) => q[1])), v = Math.max(r.v, 200), want = (d('bough') < v * 0.6 + 60) || (d('log') < v * 0.7 && d('log') > v * 0.2) || (d('kicker') < v * 0.6 && d('kicker') > 45);
    if (want && !held && r.ground) { await at(r.side ? 180 : 540, Y); await page.mouse.down(); held = true; } else if (!want && held) { await page.mouse.up(); held = false; }
    if (r.action === 'shout' || r.action === 'tea' && r.breath < 0.6) { if (!held) { await tap(360, s.H - 92); } }
    if (!held && r.ground && !r.downhill && (r.free || (1 - r.p) * r.T < 0.02)) { await tap(r.side < 0 ? 180 : r.side ? 180 : 540); if (r.flow > 0.8 && !pic) { pic = 1; await g.page.screenshot({ path: `tests/shots/e2e/${tag}-3-run.png` }); } }
    await g.wait(6);
  }
  console.log(log.join('\n'));
  const fps = await g.eval(() => { const a = window.__fr.slice(10).sort((x, y) => x - y); return { avg: +(1000 / (a.reduce((x, y) => x + y, 0) / a.length)).toFixed(1), p99ms: +a[Math.floor(a.length * 0.99)].toFixed(1) }; }); console.log('fps', fps);
  await g.wait(1300); await g.shot(`${tag}-5-result`); console.log('run', JSON.stringify(s.r));
  let sv = await g.save(); const st = sv.chores.ski.state; assert.ok(st.medals[route] >= 1, 'medal saved'); assert.ok(st.best[route] > 0, 'time saved'); assert.ok(st.ghost[route].t.length > 20, 'ghost saved'); assert.equal(st.runs, 1);
  const stars0 = sv.stars ?? sv.totalStars ?? 0;
  s = await S(); await g.tap(...s.pos.routes); s = await until((q) => q.mode === 'menu' && q.pos[route], 'back to the trails'); await g.wait(500);
  await g.tap(46, 60); await page.waitForTimeout(900); await g.shot(`${tag}-6-stars`); sv = await g.save(); assert.equal(sv.chores.ski.timesDone, 1, 'paid once'); assert.ok(sv.chores.ski.bestStars >= 1); const paid = sv.stars ?? sv.totalStars;
  await g.tap(360, s.H / 2 + 190); await g.waitForScene('forest'); await g.wait(700); await g.shot(`${tag}-7-forest`);
  sv = await g.save(); assert.equal(sv.chores.ski.timesDone, 1, 'paid once'); assert.equal(sv.stars ?? sv.totalStars, paid);
  const left = await g.eval(() => window.__game.textures.getTextureKeys().filter((q) => q.startsWith('ski.')).length); assert.equal(left, 0, 'paintings freed'); console.log('OK: medal', st.medals, 'best', st.best, 'stars', paid, 'before', stars0);
} finally { await h.close(); }
