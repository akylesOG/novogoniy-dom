// Offline audio check: renders every registered SFX and the first seconds of every track into an
// OfflineAudioContext inside the page and asserts levels. Run: node scripts/e2e/audio.mjs
import { startHarness } from '../lib/harness.mjs';

const SFX_SECONDS = 1.5;
const TRACK_SECONDS = 8;
const PEAK_MAX = 0.6;
const RMS_MIN = 1e-4;

const h = await startHarness();
let failures = 0;
const fail = (msg) => { failures++; console.error('✗ ' + msg); };
try {
  const g = await h.open('audiotest', { time: '12:00' });
  // The dev server may full-reload the page (dep optimisation / parallel edits) — retry evaluations.
  const ready = () => g.page.waitForFunction(() => window.__audioDebug && window.__sceneReady === 'audiotest', null, { timeout: 30000 });
  const evalRetry = async (fn, arg) => {
    for (let i = 0; ; i++) {
      await ready();
      try { return await g.eval(fn, arg); } catch (e) {
        if (i >= 4 || !/context was destroyed|navigation|undefined/.test(String(e))) throw e;
        console.warn('  (page reloaded, retrying)');
        await g.wait(1500);
      }
    }
  };
  const res = await evalRetry(async ({ SFX_SECONDS, TRACK_SECONDS }) => {
    const d = window.__audioDebug;
    const sfx = [];
    for (const n of d.sfxNames()) sfx.push(await d.renderSfx(n, SFX_SECONDS));
    const pitched = [];
    for (const n of d.sfxNames()) pitched.push(await d.renderSfx(n, SFX_SECONDS, 1.4));
    const tracks = [];
    for (const id of d.trackIds()) tracks.push({ ...(await d.renderTrack(id, TRACK_SECONDS)), raw: (await d.renderTrack(id, TRACK_SECONDS, true)).peak });
    return { required: d.required, names: d.sfxNames(), sfx, pitched, tracks };
  }, { SFX_SECONDS, TRACK_SECONDS });

  const engineNames = await evalRetry(async () => {
    const m = await import('/src/core/audio.ts');
    return { sfx: m.audio.sfxNames(), tracks: m.audio.trackIds() };
  });

  for (const n of res.required) {
    if (!res.names.includes(n)) fail(`required sfx "${n}" missing from recipes`);
    if (!engineNames.sfx.includes(n)) fail(`required sfx "${n}" not registered in engine`);
  }
  for (const id of ['hub', 'finale']) if (!engineNames.tracks.includes(id)) fail(`required track "${id}" not registered`);

  const pad = (s, n) => String(s).padEnd(n);
  const num = (x) => x.toFixed(3);
  console.log('\nSFX (1.5 s offline render, volume 1, pitch 1 | pitch 1.4)');
  console.log(pad('name', 11), pad('peak', 7), pad('rms', 7), pad('active s', 9), pad('peak@1.4', 9), 'req');
  res.sfx.forEach((s, i) => {
    const p2 = res.pitched[i];
    const limit = s.name === 'chime' ? 0.45 : 0.35;
    const flag = s.peak > limit ? '  (over style limit ' + limit + ')' : '';
    console.log(pad(s.name, 11), pad(num(s.peak), 7), pad(num(s.rms), 7), pad(s.activeSec.toFixed(2), 9), pad(num(p2.peak), 9),
      res.required.includes(s.name) ? '✓' : '', flag);
    for (const r of [s, p2]) {
      if (r.nan) fail(`${r.name}: NaN in output`);
      if (r.rms <= RMS_MIN) fail(`${r.name}: silent (rms ${r.rms})`);
      if (r.peak > PEAK_MAX) fail(`${r.name}: peak ${r.peak} > ${PEAK_MAX}`);
    }
  });
  console.log(`\nTracks (first ${TRACK_SECONDS} s, through music bus 0.55; raw = before bus)`);
  console.log(pad('id', 11), pad('peak', 7), pad('rms', 7), pad('raw peak', 9));
  for (const t of res.tracks) {
    console.log(pad(t.name, 11), pad(num(t.peak), 7), pad(num(t.rms), 7), pad(num(t.raw), 9));
    if (t.nan) fail(`${t.name}: NaN`);
    if (t.rms <= RMS_MIN) fail(`${t.name}: silent`);
    if (t.peak > PEAK_MAX) fail(`${t.name}: peak ${t.peak} > ${PEAK_MAX}`);
  }
  // live smoke test through the real engine: tap '♪ hub' and a few sfx pills, let the scheduler run
  const scene = await evalRetry(() => {
    const sc = window.__game.scene.getScene('audiotest');
    // find pills by label text
    const pos = {};
    for (const o of sc.children.list) {
      if (o.type !== 'Container') continue;
      const txt = o.list?.find((c) => c.type === 'Text');
      if (txt) pos[txt.text] = [o.x, o.y];
    }
    return pos;
  });
  await g.tap(...scene['♪ hub']);
  await g.wait(400);
  for (const n of ['crunch', 'chime', 'bell']) { await g.tap(...scene[n]); await g.wait(150); }
  await g.wait(2500);
  const st = await evalRetry(async () => (await import('/src/core/audio.ts')).audio.state);
  console.log(`\nlive engine: state=${st} after tapping ♪ hub + 3 sfx`);
  if (st !== 'running') fail('live AudioContext not running after gesture: ' + st);

  console.log(failures ? `\n✗ ${failures} audio check(s) failed` : `\n✓ audio: ${res.sfx.length} sfx + ${res.tracks.length} tracks OK`);
  if (failures) process.exitCode = 1;
} finally {
  await h.close();
}
