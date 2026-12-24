#!/usr/bin/env node
/**
 * Android behaviour (Pixel 7 emulation, touch + isMobile): system back button, install button, touch input,
 * long-press menu, rotate overlay, audio unlock / resume without double contexts.
 *   node scripts/e2e/android.mjs [--engine firefox]
 */
import { createServer } from 'vite';
import { chromium, firefox, devices } from '@playwright/test';

const engineName = process.argv.includes('--engine') ? process.argv[process.argv.indexOf('--engine') + 1] : 'chromium';
const engine = { chromium, firefox }[engineName];
const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
const browser = await engine.launch();
const { defaultBrowserType: _d, ...pixelFull } = devices['Pixel 7'];
const pixel = engineName === 'firefox' ? (({ isMobile: _m, ...r }) => r)(pixelFull) : pixelFull;
const { defaultBrowserType: _e, ...landFull } = devices['Pixel 7 landscape'];
const land = engineName === 'firefox' ? (({ isMobile: _m, ...r }) => r)(landFull) : landFull;
let fails = 0;
const errors = [];
const ok = (cond, msg) => { console.log(`${cond ? '✓' : '✗'} ${msg}`); if (!cond) fails++; };

async function open(ctx, q, key) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.routeWebSocket(/.*/, () => {});
  await page.addInitScript(() => {
    // count AudioContexts the game creates
    const C = window.AudioContext; window.__ctxs = [];
    window.AudioContext = class extends C { constructor(o) { super(o); window.__ctxs.push(this); } };
  });
  await page.goto(`${base}?${q}`);
  await page.waitForFunction((k) => window.__sceneReady === k, key, { timeout: 30000 });
  await page.waitForTimeout(600);
  return page;
}
const ready = (page, key, timeout = 15000) => page.waitForFunction((k) => window.__sceneReady === k, key, { timeout }).then(() => true, () => false);
const toXY = (page, x, y) => page.evaluate(([gx, gy]) => { const r = window.__game.canvas.getBoundingClientRect(); const s = r.width / window.__game.scale.width; return [r.left + gx * s, r.top + gy * s]; }, [x, y]);
const touch = async (page, x, y) => { const [px, py] = await toXY(page, x, y); await page.touchscreen.tap(px, py); await page.waitForTimeout(150); };

try {
  const ctx = await browser.newContext(pixel);

  // --- back from chores / screens
  for (const [scene, expect] of [['chore:olivier', 'hub'], ['map', 'hub'], ['settings', 'hub'], ['shop', 'hub'], ['radio', 'hub'], ['chore:skating', 'pond']]) {
    const page = await open(ctx, `scene=${scene}&reset=1&mute=1`, scene);
    await touch(page, 360, 20); // a harmless tap arms the guard entry
    await page.goBack({ timeout: 3000 }).catch(() => {});
    ok(await ready(page, expect), `back in ${scene} → ${expect}`);
    await page.close();
  }

  // --- hub: first back = toast and stay, second back within 2 s = leave the game
  {
    const page = await open(ctx, 'scene=hub&reset=1&mute=1', 'hub');
    await touch(page, 360, 20);
    const url = page.url();
    await page.goBack({ timeout: 3000 }).catch(() => {});
    await page.waitForTimeout(300);
    ok(await page.evaluate(() => document.getElementById('ny-toast')?.classList.contains('show') && window.__sceneReady === 'hub'), 'hub back #1 → toast, still on hub');
    ok(page.url() === url, 'hub back #1 keeps the URL');
    const lenBefore = await page.evaluate(() => history.length);
    await page.waitForTimeout(2300);
    ok(await page.evaluate(() => history.state?.nyGuard === 1), 'guard re-armed after 2 s');
    void lenBefore;
    await page.close();
  }

  // --- install button (synthetic beforeinstallprompt) + touch tap to start
  {
    const page = await open(ctx, 'reset=1&mute=1', 'start');
    await page.evaluate(() => {
      const e = new Event('beforeinstallprompt', { cancelable: true });
      e.prompt = () => { window.__prompted = true; return Promise.resolve(); };
      e.userChoice = Promise.resolve({ outcome: 'dismissed' });
      window.dispatchEvent(e);
    });
    await page.waitForTimeout(300);
    const btn = await page.evaluate(() => {
      const sc = window.__game.scene.getScene('start');
      const find = (l) => l.flatMap((o) => (o.list ? find(o.list) : [o]));
      const t = find(sc.children.list).find((o) => o.text?.includes('Установить'));
      return t ? { y: t.parentContainer?.y ?? t.y } : null;
    });
    ok(!!btn, 'install button shown after beforeinstallprompt');
    if (btn) {
      await touch(page, 360, btn.y);
      ok(await page.evaluate(() => window.__prompted === true), 'install button calls prompt()');
      ok(await page.evaluate(() => window.__sceneReady === 'start' && !!window.__game.scene.getScene('start').children.list.length), 'install tap does not start the game');
    }
    // contextmenu on the canvas is suppressed (long-press menu)
    ok(await page.evaluate(() => { const ev = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); window.__game.canvas.dispatchEvent(ev); return ev.defaultPrevented; }), 'long-press context menu suppressed');
    ok(await page.evaluate(() => getComputedStyle(document.body).overscrollBehaviorY === 'none' && getComputedStyle(window.__game.canvas).touchAction === 'none'), 'overscroll-behavior none, touch-action none');
    // first touch: kid picker appears (= the start tap went through), audio context unlocked exactly once
    await touch(page, 360, 700);
    await page.waitForTimeout(800);
    const a = await page.evaluate(() => ({ n: window.__ctxs.length, st: window.__ctxs.map((c) => c.state) }));
    ok(a.n === 1 && a.st[0] === 'running', `first touch unlocks audio (contexts ${a.n}, ${a.st})`);
    // app switch: hidden → visible
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
      document.dispatchEvent(new Event('visibilitychange'));
      window.dispatchEvent(new Event('focus'));
      window.dispatchEvent(new Event('pageshow'));
    });
    await page.waitForTimeout(1200);
    const b = await page.evaluate(() => ({ n: window.__ctxs.length, st: window.__ctxs.at(-1).state, open: window.__ctxs.filter((c) => c.state !== 'closed').length }));
    ok(b.st === 'running' && b.open === 1, `resume after app switch (contexts ${b.n}, open ${b.open}, ${b.st})`);
    await page.close();
  }
  await ctx.close();

  // --- landscape phone: rotate overlay; H sized for portrait; turning upright removes it
  {
    const c2 = await browser.newContext(land);
    const page = await open(c2, 'scene=hub&reset=1&mute=1', 'hub');
    const s = await page.evaluate(() => ({ rot: document.body.classList.contains('landscape-phone'), H: window.__game.scale.height }));
    ok(s.rot && s.H > 1400, `landscape: overlay on, H ${s.H} (portrait-sized)`);
    await page.setViewportSize({ width: 412, height: 839 });
    await page.waitForTimeout(500);
    const p = await page.evaluate(() => ({ rot: document.body.classList.contains('landscape-phone'), css: Math.round(window.__game.canvas.getBoundingClientRect().height) }));
    ok(!p.rot && p.css >= 830, `turned upright: overlay off, canvas ${p.css}px tall`);
    await c2.close();
  }

  // --- desktop mouse: click Settings on the hub
  {
    const c3 = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await open(c3, 'scene=hub&reset=1&mute=1', 'hub');
    const pos = await page.evaluate(() => {
      const sc = window.__game.scene.getScene('hub');
      const find = (l) => l.flatMap((o) => (o.list ? [o, ...find(o.list)] : [o]));
      const p = find(sc.children.list).find((o) => o.list?.some((t) => t.text === '⚙'));
      return p ? [p.x, p.y] : null;
    });
    if (pos) { const [x, y] = await toXY(page, pos[0], pos[1]); await page.mouse.click(x, y); }
    ok(!!pos && await ready(page, 'settings'), 'desktop: mouse click opens Settings');
    ok(await page.evaluate(() => !document.body.classList.contains('landscape-phone')), 'desktop: no rotate overlay');
    await c3.close();
  }
} finally {
  await browser.close();
  await server.close();
}
if (errors.length) { console.error('page errors:\n  ' + errors.join('\n  ')); fails++; }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
