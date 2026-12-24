// «Лесная почта»: map → region sheet → a whole route ridden with REAL mouse drags (lean, swing, swipe up to hop) → final
// door → result → map → leave (stars paid once) → forest lobby.   node scripts/e2e/ski.mjs [--lang en] [--short]
// [--region river --n 1 (opens all regions)] [--seed 5] [--full]. Default: ?skiFast=1 (≈ 35 s route); --full = the real length.
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const has = (k) => process.argv.includes(`--${k}`), arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const region = arg('region', 'birch'), n = Number(arg('n', '0')), full = has('full'), tag = `ski${has('short') ? '-short' : ''}${region === 'birch' ? '' : `-${region}`}`;
const h = await startHarness({ safari: has('short') });
try {
  const g = await h.open('chore:ski', { lang: arg('lang', 'ru'), skiSeed: arg('seed', '5'), ...(region === 'birch' ? {} : { skiOpen: '1' }), ...(full ? {} : { skiFast: '1' }) }), { page } = g;
  const S = () => g.eval(() => { const q = window.__ski; return { mode: q.mode, pos: q.pos, sheet: q.sheet, H: q.H, r: q.run, a: q.mode === 'run' ? q.raw.ahead() : [], vx: q.raw?.rope.vx ?? 0, ang: q.raw?.rope.a ?? 0 }; });
  const until = async (p, what, ms = 20000) => { const t = Date.now(); for (;;) { const s = await S().catch(() => null); if (s && p(s)) return s; if (Date.now() - t > ms) throw new Error(`timeout: ${what} ${JSON.stringify(s)}`); await g.wait(40); } };
  const k = await g.eval(() => { const c = window.__game.canvas.getBoundingClientRect(); return { x: c.left, y: c.top, s: c.width / window.__game.scale.width }; }), at = (x, y) => page.mouse.move(k.x + x * k.s, k.y + y * k.s);

  let s = await until((q) => q.mode === 'map' && q.pos.go, 'map'); await g.wait(500); await g.shot(`${tag}-1-map`);
  await g.tap(...s.pos[region]); s = await until((q) => q.sheet === 'region', 'region sheet'); await g.wait(350); await g.shot(`${tag}-2-sheet`);
  await g.tap(...s.pos[`day${n}`]); await g.tap(...s.pos.go); const t1 = Date.now(); s = await until((q) => q.mode === 'run', 'ride'); console.log('map → trail ms', Date.now() - t1, 'longest bake step', await g.eval(() => Math.max(...window.__ski.bake)));

  // ── ride with one thumb: everything goes through the real mouse
  await g.eval(() => { let l = performance.now(); window.__fr = []; const f = () => { const q = performance.now(); window.__fr.push(q - l); l = q; requestAnimationFrame(f); }; f(); });
  const Y = s.H * 0.82, t0 = Date.now(), log = []; let lastLog = 0, firstMail = 0, hops = 0, hopAt = 0, pics = 0, lift = 0; await at(360, Y); await page.mouse.down();
  for (;;) {
    s = await S(); const r = s.r; if (s.mode === 'result') break; if (Date.now() - t0 > (full ? 260000 : 90000)) throw new Error(`ride never ended ${JSON.stringify(r)}`);
    if (Date.now() - lastLog > 5000) { lastLog = Date.now(); log.push(`${r.t}s ${r.s}m x${r.x} v${r.v} flow${r.flow} mail${r.hit} cones${r.cones} falls${r.falls}`); }
    if (r.hit && !firstMail) { firstMail = r.t; await page.screenshot({ path: `tests/shots/e2e/${tag}-4-mail.png` }); } if (r.t > 6 && !pics && Math.abs(r.x) > 1.8) { pics = 1; await page.screenshot({ path: `tests/shots/e2e/${tag}-3-ride.png` }); }
    if (r.state !== 'go') { await g.wait(50); continue; }
    let goal = 0, best = 1e9; for (const q of s.a) { if (q.kind === 'cone' && q.d > 3 && q.d < 13 && q.d < best) { best = q.d; goal = q.x; } if (q.kind === 'stop' && q.d < 15) { goal = q.x - Math.sign(q.x) * 0.5; best = -1; } if (q.kind === 'can' && q.d < best && q.d < 14) { best = q.d; goal = q.x; } }
    let hop = false; for (const q of s.a) { if (q.hop < 0 || q.d > 14) continue; const px = r.x + s.vx * (q.d / r.v) * 0.6; if (q.hop < 1 && q.d < r.v * 0.36 && Math.abs(px - q.x) < q.w + 0.5) hop = true; else if (q.w < 1.6 && Math.abs(px - q.x) < q.w + 0.9) goal = q.x + (px >= q.x ? 1 : -1) * (q.w + 1.35); }
    const u = Math.max(-1, Math.min(1, (goal - r.x - s.vx * 0.36) * 0.9 + s.ang * 0.6)), x = 360 + u * 120;
    if (hop && Date.now() - hopAt > 900) { hopAt = Date.now(); hops++; for (const q of [30, 65, 100]) { await at(x, Y - q); await g.wait(8); } lift = 100; continue; }
    lift = Math.max(0, lift - 6); await at(x, Y - lift); await g.wait(14);
  }
  await page.mouse.up(); console.log(log.join('\n')); console.log('hops', hops, 'first letter at', firstMail, 's');
  const fps = await g.eval(() => { const a = window.__fr.slice(30).sort((x, y) => x - y); return { avg: +(1000 / (a.reduce((x, y) => x + y, 0) / a.length)).toFixed(1), median: +a[a.length >> 1].toFixed(1), p99ms: +a[Math.floor(a.length * 0.99)].toFixed(1) }; }); console.log('fps', fps);
  await g.wait(2200); await g.shot(`${tag}-5-result`); console.log('ride', JSON.stringify(s.r)); assert.ok(s.r.hit >= 2, 'letters delivered'); assert.ok(firstMail > 0 && firstMail < 30, 'first delivery inside 30 s'); assert.ok(s.r.swung > 2, 'the drag swings the skier');
  let sv = await g.save(); const st = sv.chores.ski.state; assert.ok((st.mail[region] ?? 0) >= n + 1, 'reply saved'); assert.equal(st.rides, 1); assert.ok(st.cones > 0 && st.trust > 0); const stars = (q) => q.stars; const before = stars(sv);
  s = await S(); await g.tap(...s.pos.map); s = await until((q) => q.mode === 'map' && q.pos.go && !q.sheet, 'back on the map'); await g.wait(1100); await g.shot(`${tag}-6-map-after`);
  await g.tap(...s.pos.mail); await until((q) => q.sheet === 'mail', 'replies'); await g.wait(400); await g.shot(`${tag}-7-replies`); const back = await g.eval(() => { const c = window.__game.scene.getScene('chore:ski'); return [c.rows.left + 46, c.rows.top + 38]; }); await g.tap(...back); await until((q) => !q.sheet, 'sheet closed by ←');
  await g.tap(...back); await page.waitForTimeout(900); sv = await g.save(); assert.equal(sv.chores.ski.timesDone, 1, 'paid once'); assert.ok(stars(sv) > before, 'stars paid'); const paid = stars(sv);
  await g.tap(360, s.H / 2 + 190); await g.waitForScene('forest'); await g.wait(700); await g.shot(`${tag}-8-forest`); sv = await g.save(); assert.equal(sv.chores.ski.timesDone, 1, 'paid once'); assert.equal(stars(sv), paid);
  const left = await g.eval(() => window.__game.textures.getTextureKeys().filter((q) => q.startsWith('ski.')).length); assert.equal(left, 0, 'paintings freed');

  // an old ski-race save opens the same map
  if (region === 'birch') { await g.eval(() => { const key = 'cozy-ny.save', q = JSON.parse(localStorage.getItem(key)); q.chores.ski.state = { runs: 4, medals: { birch: 3, evening: 1 }, best: { birch: 81.2 }, ghost: { birch: { seed: 3, temp: -6, hard: false, short: [], t: [0, 1, 2] } }, met: { elk: 2, moroz: 1 }, rival: 'vaska', streak: 'x' }; localStorage.setItem(key, JSON.stringify(q)); }); const u = new URL(page.url()); u.searchParams.delete('reset'); await page.goto(u.href); await g.waitForScene('chore:ski'); s = await until((q) => q.mode === 'map' && q.pos.go, 'map with an old save'); const m = await g.eval(() => window.__ski.save); assert.equal(m.stamps.elk, 2); assert.equal(m.mail.birch, 0); }
  console.log('OK: letters', st.mail, 'cones', st.cones, 'trust', st.trust, 'stars', paid);
} finally { await h.close(); }
