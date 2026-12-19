#!/usr/bin/env node
/**
 * Performance + offline probe for the PRODUCTION build (see docs/PERF.md for the baseline).
 *
 *   node scripts/perf.mjs [--device android] [--weak] [--no-build] [--only sizes,load,scenes,leak,offline] [--scenes hub,chore:sled]
 *                         [--unminified] [--stacks] [--cpu 4] [--secs 5] [--runs 3] [--json out.json]
 *
 * - Builds into node_modules/.perf-dist (never touches dist/, so parallel `npm run build`s don't race).
 * - Serves it like GitHub Pages: under /novogoniy-dom/, gzip for text types, no gzip for woff2/png.
 * - Chromium, iPhone 15 viewport (393×852, DPR 3, touch); --device android = Pixel 7. CPU throttled ×4 via CDP (--cpu 6).
 *   sizes   : raw + gzip bytes per file type, precache manifest size
 *   load    : cold load on "Slow 4G" (150 ms RTT, 1.6 Mbps) → time to first Start frame and to first Hub frame
 *   scenes  : per scene (?scene=): avg / p95 frame time over --secs, display objects, textures, texture MB
 *   leak    : hub → every chore → hub, twice; texture count / MB after each round
 *   offline : load, wait for the service worker, go offline, reload, reach Start and Hub
 *   update  : load deploy A, then serve a "deploy B" (marker in index.html + new revision in sw.js) and relaunch:
 *             B must be applied by itself (src/pwa.ts applies a waiting worker on the title screen), no errors
 * The machine is busy and headless WebGL is software-rendered: compare RELATIVE numbers between runs.
 */
import { build } from 'vite';
import { chromium, devices } from '@playwright/test';
import { createServer } from 'node:http';
import { readFileSync, readdirSync, statSync, existsSync, writeFileSync, cpSync, rmSync } from 'node:fs';
import { join, resolve, extname, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, arr) => {
    if (a.startsWith('--')) acc.push([a.slice(2), arr[i + 1] && !arr[i + 1].startsWith('--') ? arr[i + 1] : 'true']);
    return acc;
  }, []),
);
const OUT = resolve(args.dir ?? 'node_modules/.perf-dist');
const BASE = '/novogoniy-dom/';
const CPU = Number(args.cpu ?? 4);
const SECS = Number(args.secs ?? 5);
const only = new Set((args.only ?? 'sizes,load,scenes,leak,offline,update').split(','));
const choreIds = readdirSync(resolve('src/chores')).filter((d) => !d.startsWith('_') && existsSync(resolve('src/chores', d, 'index.ts'))).sort();
const sceneList = (args.scenes ?? ['hub', 'start', 'shop', 'wardrobe', ...choreIds.map((c) => `chore:${c}`)].join(',')).split(',');
const report = { when: new Date().toISOString(), cpu: CPU };

if (args['no-build'] !== 'true') {
  console.log('building →', relative(process.cwd(), OUT));
  await build({ logLevel: 'error', build: { outDir: OUT, emptyOutDir: true, ...(args.unminified === 'true' ? { minify: false } : {}) } });
}

// ---------- static server (GitHub Pages-like) ----------
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const GZ = new Set(['.html', '.js', '.css', '.svg', '.json', '.webmanifest']);
let ROOT = OUT; // the 'update' check swaps this to a "new deploy"
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (!url.pathname.startsWith(BASE)) { res.writeHead(404); return res.end(); }
  let f = join(ROOT, decodeURIComponent(url.pathname.slice(BASE.length)));
  if (f.endsWith('/') || f === ROOT) f = join(f, 'index.html');
  if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
  const ext = extname(f);
  let body = readFileSync(f);
  const headers = { 'content-type': MIME[ext] ?? 'application/octet-stream', 'cache-control': 'max-age=600' };
  if (GZ.has(ext) && /gzip/.test(req.headers['accept-encoding'] ?? '')) { body = gzipSync(body); headers['content-encoding'] = 'gzip'; }
  res.writeHead(200, headers);
  res.end(body);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const APP = ORIGIN + BASE;

// ---------- sizes ----------
function walk(d) { return readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? walk(p) : [p]; }); }
const kb = (n) => Math.round(n / 102.4) / 10;
if (only.has('sizes')) {
  const by = {};
  let total = 0, totalGz = 0;
  const big = [];
  for (const f of walk(OUT)) {
    const ext = extname(f) || 'other';
    const raw = statSync(f).size;
    const gz = GZ.has(ext) ? gzipSync(readFileSync(f)).length : raw;
    by[ext] ??= { files: 0, rawKB: 0, wireKB: 0 };
    by[ext].files++; by[ext].rawKB += raw / 1024; by[ext].wireKB += gz / 1024;
    total += raw; totalGz += gz;
    big.push([relative(OUT, f), kb(raw), kb(gz)]);
  }
  for (const v of Object.values(by)) { v.rawKB = Math.round(v.rawKB); v.wireKB = Math.round(v.wireKB); }
  const sw = readFileSync(join(OUT, 'sw.js'), 'utf8');
  const precache = [...sw.matchAll(/url:"([^"]+)"/g)].map((m) => m[1]);
  const precacheBytes = precache.reduce((s, u) => { const p = join(OUT, u.split('?')[0]); return s + (existsSync(p) ? statSync(p).size : 0); }, 0);
  report.sizes = { byType: by, totalKB: kb(total), wireKB: kb(totalGz), precacheEntries: precache.length, precacheKB: kb(precacheBytes),
    biggest: big.sort((a, b) => b[1] - a[1]).slice(0, 8) };
  console.log('\n== sizes =='); console.table(by);
  console.log(`total ${kb(total)} KB raw, ${kb(totalGz)} KB on the wire; precache ${precache.length} entries / ${kb(precacheBytes)} KB`);
  console.log('biggest [file, rawKB, wireKB]:', report.sizes.biggest);
}

// ---------- browser ----------
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { defaultBrowserType: _d, ...iphone } = devices['iPhone 15'];
const { defaultBrowserType: _p, ...pixel } = devices['Pixel 7'];
// --device android: Pixel 7 (412×839 @ 2.625, Android Chrome UA). --weak: also report 4 cores / 2 GB (a budget phone).
const ANDROID = args.device === 'android';
const WEAK = args.weak === 'true';
const ctxOpts = ANDROID ? pixel : { ...iphone, viewport: { width: 393, height: 852 }, deviceScaleFactor: 3 };
report.device = ANDROID ? `Pixel 7${WEAK ? ' (weak: 4 cores, 2 GB)' : ''}` : 'iPhone 15';

async function newPage(ctx, { cpu = CPU, net = false } = {}) {
  const page = await ctx.newPage();
  if (WEAK) await page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, 'hardwareConcurrency', { get: () => 4 });
    Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2 });
  });
  // window.__readyAt[key] = ms since navigation when the scene called markSceneReady (includes texture baking)
  await page.addInitScript(() => {
    let v; window.__readyAt = {};
    Object.defineProperty(window, '__sceneReady', { configurable: true, get: () => v, set: (k) => { v = k; window.__readyAt[k] ??= Math.round(performance.now()); } });
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  const cdp = await ctx.newCDPSession(page);
  if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  let bytes = 0, requests = 0;
  await cdp.send('Network.enable');
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; requests++; });
  if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 });
  return { page, errors, cdp, net: () => ({ bytes, requests }) };
}

const readyIs = (page, key, timeout = 60000) => page.waitForFunction((k) => window.__sceneReady === k, key, { timeout, polling: 50 });

/** Texture stats from Phaser's texture manager: count + sum(w*h*4) over all sources. */
const texStats = (page) => page.evaluate(() => {
  const tm = window.__game.textures;
  let n = 0, bytes = 0; const rows = [];
  for (const [key, t] of Object.entries(tm.list)) {
    if (key.startsWith('__')) continue;
    n++;
    let b = 0; for (const s of t.source) b += s.width * s.height * 4;
    bytes += b; rows.push([key, t.source[0]?.width, t.source[0]?.height, Math.round(b / 1024)]);
  }
  rows.sort((a, b) => b[3] - a[3]);
  return { textures: n, texMB: Math.round(bytes / 1048576 * 10) / 10, top: rows.slice(0, 10) };
});

const objStats = (page) => page.evaluate(() => {
  const g = window.__game;
  const count = (list) => list.reduce((s, o) => s + 1 + (o.list ? count(o.list) : 0), 0);
  const scenes = g.scene.getScenes(true);
  return { objects: scenes.reduce((s, sc) => s + count(sc.children.list), 0), canvas: `${g.canvas.width}x${g.canvas.height}`,
    css: `${Math.round(g.canvas.getBoundingClientRect().width)}x${Math.round(g.canvas.getBoundingClientRect().height)}`,
    renderer: (g.renderer.type === 2 ? 'webgl' : 'canvas') + (g.config.antialiasGL ? '' : ' (no MSAA)') };
});

const frameStats = (page, secs) => page.evaluate((ms) => new Promise((done) => {
  const d = []; let last = performance.now(); const end = last + ms;
  const tick = (t) => { d.push(t - last); last = t; if (t < end) requestAnimationFrame(tick); else {
    d.sort((a, b) => a - b);
    const avg = d.reduce((s, x) => s + x, 0) / d.length;
    done({ frames: d.length, avgMs: Math.round(avg * 10) / 10, p95Ms: Math.round(d[Math.floor(d.length * 0.95)] * 10) / 10, fps: Math.round(1000 / avg) });
  } };
  requestAnimationFrame(tick);
}), secs * 1000);

// ---------- load ----------
if (only.has('load')) {
  console.log('\n== cold load (Slow 4G, CPU ×' + CPU + ') ==');
  report.load = {};
  const RUNS = Number(args.runs ?? 3);
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  for (const [name, q, key] of [['start', '?reset=1&mute=1', 'start'], ['hub', '?scene=hub&reset=1&mute=1', 'hub']]) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const ctx = await browser.newContext({ ...ctxOpts, serviceWorkers: 'block' });
      const { page, net, errors } = await newPage(ctx, { net: true });
      await page.addInitScript(() => {
        // first rendered frame after the scene became ready
        const iv = setInterval(() => { if (window.__sceneReady) { clearInterval(iv); requestAnimationFrame(() => requestAnimationFrame(() => { window.__firstFrame = performance.now(); })); } }, 10);
      });
      await page.goto(APP + q);
      await readyIs(page, key, 120000);
      await page.waitForFunction(() => window.__firstFrame, null, { timeout: 30000 });
      const t = await page.evaluate(() => ({ frame: Math.round(window.__firstFrame), dcl: Math.round(performance.getEntriesByType('navigation')[0].domContentLoadedEventEnd) }));
      runs.push({ ...t, ...net(), errors });
      await ctx.close();
    }
    const r = { firstFrameMs: med(runs.map((x) => x.frame)), allRuns: runs.map((x) => x.frame), domContentLoadedMs: med(runs.map((x) => x.dcl)),
      wireKB: kb(runs[0].bytes), requests: runs[0].requests, errors: runs.flatMap((x) => x.errors) };
    report.load[name] = r;
    console.log(`${name}: first frame median ${r.firstFrameMs} ms of [${r.allRuns}] (DCL ${r.domContentLoadedMs} ms), ${r.wireKB} KB over ${r.requests} requests`, r.errors.length ? r.errors : '');
  }
}

// ---------- scenes ----------
if (only.has('scenes')) {
  console.log(`\n== scenes (CPU ×${CPU}, ${SECS}s each) ==`);
  report.scenes = {};
  const ctx = await browser.newContext({ ...ctxOpts, serviceWorkers: 'block' });
  for (const sc of sceneList) {
    const { page, errors } = await newPage(ctx);
    try {
      await page.goto(APP + `?scene=${encodeURIComponent(sc)}&reset=1&mute=1&time=22:00${args.params ? '&' + args.params : ''}`);
      await readyIs(page, sc, 90000);
      await page.waitForTimeout(1500);
      const f = await frameStats(page, SECS);
      const o = await objStats(page);
      const tx = await texStats(page);
      const readyMs = await page.evaluate((k) => window.__readyAt[k], sc);
      report.scenes[sc] = { readyMs, ...f, ...o, textures: tx.textures, texMB: tx.texMB, top: tx.top.slice(0, 5), errors };
      console.log(`${sc.padEnd(16)} ready ${String(readyMs).padStart(5)} ms  avg ${String(f.avgMs).padStart(5)} ms  p95 ${String(f.p95Ms).padStart(5)} ms  objs ${String(o.objects).padStart(4)}  tex ${tx.textures} / ${tx.texMB} MB  canvas ${o.canvas} (css ${o.css}) ${o.renderer}`, errors.length ? errors : '');
    } catch (e) { report.scenes[sc] = { error: String(e).slice(0, 200) }; console.log(sc, 'FAILED', String(e).slice(0, 200)); }
    await page.close();
  }
  await ctx.close();
}

// ---------- leak ----------
if (only.has('leak')) {
  console.log('\n== leak: hub → every chore → hub, ×2 ==');
  const ctx = await browser.newContext({ ...ctxOpts, serviceWorkers: 'block' });
  const { page, errors } = await newPage(ctx, { cpu: 1 });
  await page.goto(APP + '?scene=hub&reset=1&mute=1');
  await readyIs(page, 'hub');
  const go = async (key) => {
    await page.evaluate((k) => { const g = window.__game; g.scene.getScenes(true)[0].scene.start(k); }, key);
    try { await readyIs(page, key, 60000); } catch (e) { throw new Error(`leak: ${key} never became ready. Page errors: ${errors.join(' | ') || 'none'}`); }
    await page.waitForTimeout(400);
  };
  const rounds = [{ round: 0, ...(await texStats(page)) }];
  const heap = async () => page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1048576));
  rounds[0].heapMB = await heap();
  const keys = () => page.evaluate(() => Object.keys(window.__game.textures.list).filter((k) => !k.startsWith('__')));
  const retained = {};
  for (let r = 1; r <= 2; r++) {
    for (const c of choreIds) {
      const before = new Set(await keys());
      await go(`chore:${c}`); await go('hub');
      const added = (await keys()).filter((k) => !before.has(k));
      if (r === 1) retained[c] = added.length ? `${added.length}: ${added.slice(0, 6).join(', ')}${added.length > 6 ? ' …' : ''}` : '0';
    }
    if (r === 1) { console.log('textures still alive after leaving each chore (round 1):'); console.table(retained); }
    const s = await texStats(page);
    rounds.push({ round: r, ...s, heapMB: await heap() });
  }
  report.leak = rounds.map(({ top, ...x }) => x);
  report.leak.push({ topAfter: rounds.at(-1).top });
  console.table(rounds.map(({ top, ...x }) => x));
  console.log('largest textures after 2 rounds [key, w, h, KB]:', rounds.at(-1).top);
  // per-frame listeners left on each (now stopped) chore scene after 2 visits — should not grow with visits
  const stale = await page.evaluate(() => Object.fromEntries(window.__game.scene.getScenes(false).filter((s) => s.sys.settings.key.startsWith('chore:'))
    .map((s) => [s.sys.settings.key, ['preupdate', 'update', 'postupdate'].map((e) => s.sys.events.listenerCount(e)).join('/')])));
  report.leakListeners = stale;
  console.log('pre/update/post listeners on stopped chore scenes after 2 visits:', stale);
  if (errors.length) console.log('errors:', errors);
  await ctx.close();
}

// ---------- offline ----------
if (only.has('offline')) {
  console.log('\n== offline ==');
  const ctx = await browser.newContext(ctxOpts);
  const { page, errors } = await newPage(ctx, { cpu: 1 });
  const failed = [];
  page.on('requestfailed', (r) => failed.push(r.url().replace(ORIGIN, '')));
  await page.goto(APP + '?reset=1&mute=1');
  await readyIs(page, 'start');
  const sw = await page.evaluate(async () => {
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 30000))]);
    if (!reg) return { ok: false };
    // wait until precache finished (SW activated)
    for (let i = 0; i < 300 && reg.active?.state !== 'activated'; i++) await new Promise((r) => setTimeout(r, 100));
    const keys = await caches.keys();
    let entries = 0; for (const k of keys) entries += (await (await caches.open(k)).keys()).length;
    return { ok: reg.active?.state === 'activated', scope: reg.scope, caches: keys, entries };
  });
  await ctx.setOffline(true);
  let res = {};
  try {
    await page.reload();
    await readyIs(page, 'start', 30000);
    res.start = 'ok';
    await page.goto(APP + '?scene=hub&mute=1');
    await readyIs(page, 'hub', 30000);
    res.hub = 'ok';
    for (const c of ['olivier', 'sled']) { await page.goto(APP + `?scene=chore:${c}&mute=1`); await readyIs(page, `chore:${c}`, 30000); res[c] = 'ok'; }
  } catch (e) { res.error = String(e).slice(0, 200); }
  const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`)).catch(() => []);
  report.offline = { sw, ...res, failedRequests: failed, fontsLoaded: fonts, errors };
  console.log(JSON.stringify(report.offline, null, 1));
  await ctx.close();
}

// ---------- update (new deploy → next launch gets it) ----------
if (only.has('update')) {
  console.log('\n== update flow ==');
  const B = OUT + '-b';
  cpSync(OUT, B, { recursive: true });
  writeFileSync(join(B, 'index.html'), readFileSync(join(B, 'index.html'), 'utf8').replace('</body>', '<!-- deploy-B --></body>'));
  writeFileSync(join(B, 'sw.js'), readFileSync(join(B, 'sw.js'), 'utf8').replace(/(\{url:"index\.html",revision:")[^"]*/, '$1deploy-b'));
  const ctx = await browser.newContext(ctxOpts);
  const { page, errors } = await newPage(ctx, { cpu: 1 });
  const res = {};
  try {
    await page.goto(APP + '?mute=1');
    await readyIs(page, 'start');
    await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; for (let i = 0; i < 300 && r.active?.state !== 'activated'; i++) await new Promise((x) => setTimeout(x, 100)); });
    ROOT = B;
    const t0 = Date.now();
    await page.reload(); // "next launch": served by the old worker, which finds deploy B
    await page.waitForFunction(() => document.documentElement.innerHTML.includes('deploy-B'), null, { timeout: 60000, polling: 250 });
    await readyIs(page, 'start');
    res.applied = `yes, ${Date.now() - t0} ms after relaunch (on the title screen)`;
  } catch (e) {
    res.applied = 'NO: ' + String(e).slice(0, 160);
    res.sw = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return { active: r?.active?.state, waiting: r?.waiting?.state, installing: r?.installing?.state, scene: window.__sceneReady }; }).catch((x) => String(x));
  }
  ROOT = OUT;
  rmSync(B, { recursive: true, force: true });
  report.update = { ...res, errors };
  console.log(report.update);
  await ctx.close();
}

await browser.close();
server.close();
if (args.json) writeFileSync(args.json, JSON.stringify(report, null, 1));
