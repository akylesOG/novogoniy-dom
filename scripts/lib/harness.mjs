/**
 * Test harness for scripted play-throughs (used by e2e scripts in scripts/e2e/*.mjs).
 *
 *   import { startHarness } from '../lib/harness.mjs';
 *   const h = await startHarness();                       // dev server + iPhone-sized browser
 *   const g = await h.open('chore:olivier', { time: '17:00', lang: 'ru' });
 *   await g.tap(360, 800);                                // GAME coordinates (720 wide)
 *   await g.drag([[100, 900], [360, 700]]);               // finger path through points
 *   await g.circle(360, 800, 90, 3);                      // 3 stirring turns, radius 90
 *   await g.hold(360, 800, 1500);                         // press-hold 1.5 s
 *   await g.waitForScene('hub');                          // wait until a scene calls markSceneReady
 *   const save = await g.save();                          // current save object
 *   await g.shot('olivier-step2');                        // tests/shots/e2e/olivier-step2.png
 *   await h.close();
 *
 * Errors from the page are collected in g.errors; h.close() prints them and sets process.exitCode = 1.
 */
import { gpuLaunch } from './browser.mjs';
import { createServer } from 'vite';
import { chromium, webkit, devices } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

/** Wait (max 8s) until no active scene camera is mid fade-in, so shots are not dimmed by slow headless frames. */
export async function settleFades(page) {
  await page.waitForFunction(() => {
    const g = window.__game; if (!g) return true;
    return g.scene.getScenes(true).every((sc) => { const f = sc.cameras?.main?.fadeEffect; return !f || !(f.isRunning && f.direction === false); });
  }, null, { timeout: 8000 }).catch(() => {});
}

export async function startHarness({ engine = 'chromium', safari = false } = {}) {
  const server = await createServer({ server: { port: 0, host: '127.0.0.1' }, logLevel: 'error' });
  await server.listen();
  const base = `http://127.0.0.1:${server.httpServer.address().port}/`;
  const browser = await (engine === 'webkit' ? webkit.launch() : chromium.launch(gpuLaunch));
  const { defaultBrowserType: _d, ...iphone } = devices['iPhone 15'];
  const ctx = await browser.newContext({ ...iphone, viewport: safari ? { width: 393, height: 659 } : { width: 393, height: 852 } });
  const shotDir = resolve('tests/shots/e2e');
  mkdirSync(shotDir, { recursive: true });
  const allErrors = [];

  async function open(scene, params = {}) {
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    allErrors.push(errors);
    // Block Vite's HMR websocket (mocked, never connects) so files edited by other agents
    // don't live-reload this page mid-test. Pass { hmr: '1' } in params to keep it.
    const { hmr, ...rest } = params;
    if (hmr !== '1') await page.routeWebSocket(/.*/, () => {});
    const q = new URLSearchParams({ scene, reset: '1', mute: '1', ...rest });
    await page.goto(`${base}?${q}`);
    await page.waitForFunction((k) => window.__sceneReady === k, scene, { timeout: 20000 });
    await page.waitForTimeout(500);

    // game units → CSS pixels
    const map = async (x, y) => page.evaluate(([gx, gy]) => {
      const c = window.__game.canvas.getBoundingClientRect();
      const s = c.width / window.__game.scale.width;
      return [c.left + gx * s, c.top + gy * s];
    }, [x, y]);

    const g = {
      page, errors,
      async tap(x, y) { const [px, py] = await map(x, y); await page.mouse.move(px, py); await page.mouse.down(); await page.waitForTimeout(40); await page.mouse.up(); await page.waitForTimeout(60); },
      async drag(points, stepMs = 16, stepsPerSeg = 8) {
        const pts = [];
        for (const [x, y] of points) pts.push(await map(x, y));
        await page.mouse.move(pts[0][0], pts[0][1]);
        await page.mouse.down();
        for (let i = 1; i < pts.length; i++) {
          const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
          for (let k = 1; k <= stepsPerSeg; k++) { await page.mouse.move(ax + (bx - ax) * k / stepsPerSeg, ay + (by - ay) * k / stepsPerSeg); await page.waitForTimeout(stepMs); }
        }
        await page.mouse.up();
        await page.waitForTimeout(80);
      },
      async circle(cx, cy, r, turns = 1, steps = 24) {
        const pts = [];
        for (let i = 0; i <= turns * steps; i++) { const a = (i / steps) * Math.PI * 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); }
        await g.drag(pts, 12, 2);
      },
      async hold(x, y, ms) { const [px, py] = await map(x, y); await page.mouse.move(px, py); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); await page.waitForTimeout(60); },
      async wait(ms) { await page.waitForTimeout(ms); },
      async waitForScene(key, timeout = 15000) { await page.waitForFunction((k) => window.__sceneReady === k, key, { timeout }); },
      async save() { return page.evaluate(() => JSON.parse(localStorage.getItem('cozy-ny.save') || 'null')); },
      async shot(name) { const f = `${shotDir}/${name}.png`; await settleFades(page); await page.screenshot({ path: f }); console.log(f); return f; },
      async eval(fn, arg) { return page.evaluate(fn, arg); },
    };
    return g;
  }

  async function close() {
    await browser.close();
    await server.close();
    const errs = allErrors.flat();
    if (errs.length) { console.error('Page errors:\n  ' + errs.join('\n  ')); process.exitCode = 1; }
  }

  return { open, close, base };
}
