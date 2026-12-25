/** Balance check: a careful, a wild and a clumsy driver on every ride, fast. node scripts/e2e/cablecar-bot.mjs [ride,ride] */
import { startHarness } from '../lib/harness.mjs';
const h = await startHarness(), list = (process.argv[2] ?? '0,1,2,3,4,5,6,7,8').split(','), styles = (process.argv[3] ?? 'care,wild,floor').split(',');
// where a thoughtful player would put everybody
const ORDER = [null, ['granny', 'baker', 'cake', 'samovar'], ['petka', 'ball', 'cellist', 'cello'], ['baker', 'cake', 'fir', 'granny', 'goat'], ['postman', 'baker', 'merchant', 'gift', 'bath'], ['tim', 'merchant', 'cello', 'ball', 'tom'], ['snowman', 'singer', 'sleeper', 'cat', 'samovar'], null, ['granny', 'master', 'petka', 'fir', 'cake', 'gift']];
for (const n of list) for (const style of styles) {
  const g = await h.open('chore:cablecar', { lang: 'ru', time: '22:00', ccGo: n, ccAll: '9', ccSpeed: '3' }); await g.page.waitForFunction(() => window.__cablecar?.mode === 'ride');
  const r = await g.page.evaluate(([style, order]) => new Promise((ok) => {
    const c = window.__cablecar, R = c.run; if (order) order.forEach((id, i) => R.enter(R.crew.find(id), -230 + (460 * i) / (order.length - 1), -100)); else R.loadAll(); R.go(); let near = 0; let t = 0, maxR = 0, slips = 0; const seen = {}, T0 = performance.now(); const f = () => {
      const i = c.info; if (!i || i.phase === 'over' || c.mode === 'result' || t > 9000) { ok({ t: Math.round((performance.now() - T0) / 1000 * 3), maxR: +maxR.toFixed(2), slips, ux: i?.ux, hits: i?.hits, view: i?.view, cake: seen.log, crew: (i?.crew ?? []).filter((a) => a.wish || a.id === 'cake').map((a) => `${a.id}:${a.m}${a.id === 'cake' ? '/st' + a.st : ''}`).join(' ') }); return; }
      t++; const ck = i.crew.find((a) => a.id === 'cake'); if (ck && ck.st !== (seen.c ?? 0)) { seen.c = ck.st; (seen.log ??= []).push([ck.st, Math.round(i.x), Math.round(i.v), +i.r.toFixed(2)]); } maxR = Math.max(maxR, Math.abs(i.r)); if (i.slip > 0.5) slips++; const left = i.end - i.x; let w = style === 'floor' ? 1 : style === 'wild' ? 1 : 0.55;
      if (style !== 'floor') { if (style === 'care' && i.next < 260) w = 0.32; if (i.gust?.on) w = i.gust.d > 0 ? 0.15 : 1; if (i.ice) w = Math.min(w, i.v / 470 + 0.2); const v = i.marks.find((m) => m.k === 'view' && Math.abs(m.x - i.x) < 420); if (v && !i.view) w = Math.min(w, Math.max(0, (v.x + 60 - i.x) / 500)); if (left < 800) w = Math.min(w, Math.max(0.07, (left - 20) / 700)); if (left < 60) w = 0; }
      if (style === 'care') { const k = 0.012; w = R.want + Math.max(-k * 1.6, Math.min(k, w - R.want)); } R.want = w; for (const a of R.crew.all) if (a.wish?.k === 'near' && a.b && R.crew.held !== a) { const o = R.crew.find(a.wish.to); if (o?.b && !a.near) { if (++near > 40) { near = 0; R.crew.hx = o.b.x + (a.b.x > o.b.x ? 80 : -80); R.crew.hy = -260; R.crew.grab(a); seen.h = 25; } } } if (seen.h && --seen.h === 0) R.crew.grab(null); if (i.meet && !seen.b) { seen.b = 1; } requestAnimationFrame(f); }; f(); }), [style, ORDER[n]]);
  console.log(n, style, JSON.stringify(r)); await g.page.close();
}
await h.close();
