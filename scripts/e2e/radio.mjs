// Radio (радиола) e2e: fresh install → the built-in melodies are listed → ▶ plays the first one (rendered to a WAV
// on the phone, or live while it renders) → the WAV lands in the song cache → next melody → hide / show a melody.
// Then the player's own songs: add through the file picker, play, next, auto-advance into the melodies (cached WAV),
// shuffle, reload → songs persist, the cached melody loads from the cache and the radio resumes on the first tap,
// built-in game music stays silent while the radio plays, back to the hub → still playing, remove a song, pause →
// game music returns.
//
//   node scripts/e2e/radio.mjs [--shots] [--safari] [--m4a /path/to/song.m4a]
//
// Test songs are generated WAVs written to a temp dir (never into the repo). Headless Chromium may not decode
// AAC/m4a, so an m4a (if given) is only checked to import and be listed.
import { mkdtempSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startHarness } from '../lib/harness.mjs';

const argv = process.argv.slice(2);
const SHOTS = argv.includes('--shots');
const SAFARI = argv.includes('--safari');
const m4aArg = argv.includes('--m4a') ? argv[argv.indexOf('--m4a') + 1] : null;

function wav(file, secs, freq) {
  const sr = 22050, n = Math.round(sr * secs);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVE', 8); b.write('fmt ', 12);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin((2 * Math.PI * freq * i) / sr) * 3000), 44 + i * 2);
  writeFileSync(file, b);
  return file;
}

const dir = mkdtempSync(join(tmpdir(), 'radio-e2e-'));
// long enough not to end by themselves on a slow, busy machine (the end of a song is tested by seeking)
const songA = wav(join(dir, 'Дед Мороз — Зимняя песенка.wav'), 120, 440);
const songB = wav(join(dir, '02 Jingle_Test.wav'), 120, 523);
const songC = wav(join(dir, 'Snow Choir - Midnight Bells.wav'), 120, 392);
const notAudio = join(dir, 'notes.txt');
writeFileSync(notAudio, 'not a song');

/** Poll (from node) until the radio holds at least n of the player's own songs. */
async function waitTracks(g, n, timeout = 15000) {
  const t0 = Date.now();
  for (;;) {
    const k = await g.eval(async () => { const { radio } = await import('/src/radio/player.ts'); await radio.ready; return radio.mine.length; });
    if (k >= n) return k;
    if (Date.now() - t0 > timeout) throw new Error(`timed out waiting for ${n} songs (have ${k})`);
    await g.wait(250);
  }
}

let failures = 0;
const ok = (cond, msg) => { if (cond) console.log('✓ ' + msg); else { failures++; console.error('✗ ' + msg); } };

const h = await startHarness({ safari: SAFARI });
const sfx = SAFARI ? '-safari' : '';
try {
  // ---------------------------------------------------------------- empty radio
  let g = await h.open('radio', { time: '12:00', lang: 'ru', mute: '0' });
  const R = () => g.eval(async () => {
    const { radio } = await import('/src/radio/player.ts');
    const { audio } = await import('/src/core/audio.ts');
    await radio.ready;
    const el = radio.element;
    return {
      n: radio.mine.length, all: radio.tracks.length, titles: radio.mine.map((t) => [t.title, t.artist ?? null]), cur: radio.current?.title ?? null,
      curId: radio.current?.id ?? null, builtin: !!radio.current?.builtin,
      playing: radio.playing, preparing: radio.preparing, live: radio.isLive, on: radio.on, shuffle: radio.shuffle, t: el?.currentTime ?? 0, src: el?.src ?? '',
      yielded: audio.musicYielded, musicGain: audio.musicBus?.gain.value ?? null, ctx: audio.state,
      renders: (window.__radioRenders ?? []).map((r) => ({ ...r })),
    };
  });
  /** Poll until cond(state) holds (or time out → last state). */
  const until = async (cond, timeout = 15000, step = 250) => {
    const t0 = Date.now();
    for (;;) { const st = await R(); if (cond(st) || Date.now() - t0 > timeout) return st; await g.wait(step); }
  };
  const cached = () => g.eval(async () => (await import('/src/radio/songcache.ts')).cachedSongs());
  /** Screen y of the first list row matching pred (scrolls it into view). */
  const rowY = (pred) => g.eval((src) => {
    const sc = window.__game.scene.getScene('radio');
    const f = new Function('r', 'return (' + src + ')(r)');
    const r = sc.rows.find((x) => x.track && f(x));
    if (!r) return null;
    sc.scrollY = Math.min(sc.maxScroll, Math.max(0, r.y - 10)); sc.vel = 0; sc.applyScroll();
    return sc.Lo.listTop - sc.scrollY + r.y + r.h / 2;
  }, pred.toString());
  const Lo = () => g.eval(() => {
    const sc = window.__game.scene.getScene('radio');
    return { ...sc.Lo, H: window.__game.scale.height };
  });
  let L = await Lo();
  if (SHOTS) await g.shot(`radio-empty${sfx}_1200_ru`);
  let s = await R();
  ok(s.n === 0, 'starts with none of the player\'s own songs');
  ok(s.all === 8 && s.builtin, `the 8 built-in melodies are listed (${s.all}), current "${s.cur}"`);
  const headings = await g.eval(() => window.__game.scene.getScene('radio').list.list.flatMap((c) => c.list ?? []).filter((o) => o.type === 'Text').map((o) => o.text));
  ok(headings.includes('НОВОГОДНИЕ МЕЛОДИИ') && headings.includes('МОИ ПЕСНИ'), 'two sections: «Новогодние мелодии» + «Мои песни»');

  // ---------------------------------------------------------------- fresh install: first ▶ plays a melody
  const firstId = s.curId;
  await g.tap(360, L.ctrlY);
  await g.wait(150);
  s = await R();
  ok(s.on && (s.preparing || s.playing), `first tap on ▶ → preparing/playing (preparing=${s.preparing}, playing=${s.playing})`);
  if (SHOTS && s.preparing) await g.page.screenshot({ path: 'tests/shots/e2e/radio-preparing_1200_ru.png' });
  s = await until((x) => x.playing, 12000);
  ok(s.playing, `the melody plays (${s.live ? 'live while rendering' : 'from its WAV'}, t=${s.t.toFixed(2)})`);
  s = await until((x) => x.renders.some((r) => r.id === firstId.slice(2) && r.from === 'render'), 90000, 500);
  const r1 = s.renders.find((r) => r.id === firstId.slice(2) && r.from === 'render');
  ok(!!r1, `rendered to a WAV: ${JSON.stringify(r1)}`);
  let c = await cached();
  ok(c.some((x) => x.id === firstId.slice(2) && x.size > 1e6), `WAV in the song cache (${c.map((x) => `${x.id} ${(x.size / 1e6).toFixed(1)} MB`).join(', ')})`);
  if (!s.live) ok(s.src.startsWith('blob:') && s.t > 0.3, `element plays the WAV (t=${s.t.toFixed(2)})`);
  ok(s.yielded && s.musicGain !== null && s.musicGain < 0.05, `game music silent while a melody plays (gain=${s.musicGain?.toFixed(3)})`);
  if (SHOTS) await g.shot(`radio-melody${sfx}_1200_ru`);

  // next melody (prefetched in the background) → plays; its WAV is cached too
  await g.tap(360 + 150, L.ctrlY);
  s = await until((x) => x.playing && x.curId !== firstId, 15000);
  ok(s.playing && s.curId !== firstId && s.builtin, `next → "${s.cur}" playing (${s.live ? 'live' : 'WAV'})`);
  const secondId = s.curId;
  s = await until((x) => x.renders.some((r) => r.id === secondId.slice(2)), 90000, 500);
  ok(s.renders.some((r) => r.id === secondId.slice(2)), `second melody rendered: ${JSON.stringify(s.renders.find((r) => r.id === secondId.slice(2)))}`);
  // back to the first one → now straight from the cache, as a WAV
  await g.tap(360 - 150, L.ctrlY); // prev (song < 4 s in? → restarts; tap again if needed)
  s = await until((x) => x.playing, 5000);
  if (s.curId !== firstId) { await g.tap(360 - 150, L.ctrlY); s = await until((x) => x.playing && x.curId === firstId, 5000); }
  s = await until((x) => x.playing && x.src.startsWith('blob:') && x.t > 0.2, 5000);
  ok(s.curId === firstId && s.playing && s.src.startsWith('blob:') && !s.live, `prev → "${s.cur}" plays its cached WAV at once (t=${s.t.toFixed(2)})`);

  // hide / show a melody (edit mode)
  await g.tap(720 - 112, L.bottomY); // «Править»
  await g.wait(300);
  let y = await rowY((r) => r.track.id === 'b:silent');
  await g.tap(720 - 36 - 80, y);
  await g.wait(300);
  s = await R();
  ok(s.all === 7, `«Скрыть» hides a melody from the playlist (${s.all})`);
  if (SHOTS) await g.shot(`radio-edit-melodies${sfx}_1200_ru`);
  y = await rowY((r) => r.track.id === 'b:silent');
  await g.tap(720 - 36 - 80, y);
  await g.wait(300);
  s = await R();
  ok(s.all === 8, `«Показать» brings it back (${s.all})`);
  await g.tap(720 - 112, L.bottomY); // «Готово»
  await g.wait(200);
  await g.tap(360, L.ctrlY); // pause
  await g.wait(400);

  // ---------------------------------------------------------------- add 2 songs through the picker (+ junk, + a duplicate)
  const [chooser] = await Promise.all([g.page.waitForEvent('filechooser', { timeout: 5000 }), g.tap(360, L.bottomY)]);
  ok(chooser.isMultiple(), 'file picker opens from the Add button (multiple)');
  await chooser.setFiles([songA, songB, notAudio]);
  await waitTracks(g, 2);
  await g.wait(400);
  s = await R();
  ok(s.n === 2, `2 songs added (got ${s.n})`);
  ok(s.titles[0][0] === 'Зимняя песенка' && s.titles[0][1] === 'Дед Мороз', `title/artist parsed: ${JSON.stringify(s.titles[0])}`);
  ok(s.titles[1][0] === 'Jingle Test' && s.titles[1][1] === null, `numbered name cleaned: ${JSON.stringify(s.titles[1])}`);
  // duplicate via setInputFiles on the hidden input
  await g.page.setInputFiles('#radio-file', [songA]);
  await g.wait(800);
  s = await R();
  ok(s.n === 2, 'duplicate (same name + size) skipped');
  if (SHOTS) await g.shot(`radio-songs${sfx}_1200_ru`);

  // ---------------------------------------------------------------- play
  ok(s.cur === 'Зимняя песенка', `the first own song became the current one ("${s.cur}")`);
  await g.tap(360, L.ctrlY);
  await g.wait(1500);
  s = await R();
  ok(s.playing && s.on, 'play button starts the radio');
  ok(s.t > 0.3, `audio element is advancing (t=${s.t.toFixed(2)})`);
  ok(s.yielded && s.musicGain !== null && s.musicGain < 0.05, `built-in music silent while the radio plays (gain=${s.musicGain?.toFixed(3)}, ctx=${s.ctx})`);
  const save1 = await g.save();
  ok(save1.radio.on === true, 'save.radio.on persisted');
  if (SHOTS) { await g.wait(1200); await g.shot(`radio-playing${sfx}_1200_ru`); }

  // ---------------------------------------------------------------- next + shuffle
  const before = s.cur;
  await g.tap(360 + 150, L.ctrlY);
  await g.wait(700);
  s = await R();
  ok(s.cur !== before && s.playing, `next → "${s.cur}" playing`);
  // end of a song → the next one starts by itself
  const beforeEnd = s.cur;
  await g.eval(async () => { const { radio } = await import('/src/radio/player.ts'); radio.element.currentTime = radio.element.duration - 0.3; });
  s = await until((x) => x.cur !== beforeEnd && x.playing, 6000);
  ok(s.cur !== beforeEnd && s.playing, `song ended → auto-advance to "${s.cur}" (across sections: ${s.builtin ? 'a melody, ' + (s.live ? 'live' : 'cached WAV') : 'own song'})`);
  await g.tap(36 + 124, L.volY);
  await g.wait(300);
  s = await R();
  ok(s.shuffle === true && (await g.save()).radio.shuffle === true, 'shuffle on + saved');

  // ---------------------------------------------------------------- 3rd song (+ optional m4a) via the hidden input
  const extra = [songC];
  if (m4aArg && existsSync(m4aArg)) extra.push(m4aArg);
  await g.page.setInputFiles('#radio-file', extra);
  await waitTracks(g, 2 + extra.length);
  s = await R();
  ok(s.n === 2 + extra.length, `setInputFiles adds ${extra.length} more (now ${s.n})`);
  if (extra.length > 1) ok(s.titles.some(([t]) => /\S/.test(t)), `m4a listed: ${JSON.stringify(s.titles.at(-1))}`);
  const curBeforeReload = s.curId;

  // ---------------------------------------------------------------- reload: songs persist, radio resumes on first tap
  await g.page.close();
  g = await h.open('radio', { time: '22:00', lang: 'en', mute: '0', reset: '0' });
  L = await Lo();
  s = await R();
  ok(s.n === 2 + extra.length && s.all === 8 + 2 + extra.length, `songs persist after reload (${s.n} own + melodies = ${s.all})`);
  ok(s.on && !s.playing, 'radio is "on" but waits for a tap');
  ok(s.curId === curBeforeReload, `current song restored ("${s.cur}", now in English)`);
  if (s.builtin) {
    s = await until((x) => x.src.startsWith('blob:'), 5000);
    ok(s.src.startsWith('blob:') && s.renders.some((r) => r.from === 'cache') && !s.renders.some((r) => r.from === 'render'), `melody loaded from the song cache, no re-render (${JSON.stringify(s.renders)})`);
  }
  await g.tap(600, L.topY); // a neutral tap (title area)
  s = await until((x) => x.playing, 4000);
  ok(s.playing, 'first tap after launch resumes the radio');
  ok(s.yielded && s.musicGain < 0.05, `built-in music silent after resume (gain=${s.musicGain?.toFixed(3)})`);
  if (SHOTS) await g.shot(`radio-playing${sfx}_2200_en`);

  // ---------------------------------------------------------------- back to the hub: still playing
  await g.tap(28 + 46, L.topY);
  await g.waitForScene('hub', 60000);
  await g.wait(2500);
  s = await R();
  ok(s.playing, 'radio keeps playing in the hub');
  ok(s.musicGain < 0.05, `hub music stays silent (gain=${s.musicGain?.toFixed(3)})`);
  let notes = 0;
  for (let i = 0; i < 20 && !notes; i++) {
    notes = await g.eval(() => window.__game.scene.getScene('hub').children.list.filter((o) => o.texture?.key === 'radio.note').length);
    if (!notes) await g.wait(400);
  }
  ok(notes > 0, `notes float up from the hub radiola (${notes})`);
  if (SHOTS) await g.shot(`hub-radio-playing${sfx}_2200_en`);

  // hub radiola → radio scene
  const floorY = Math.round(L.H * 0.52 + 100) - 36;
  await g.tap(419, floorY - 126);
  await g.waitForScene('radio', 60000);
  ok(true, 'tapping the hub radiola opens the radio');
  await g.wait(500);
  L = await Lo();

  // ---------------------------------------------------------------- remove a song (edit mode → ✕ → confirm)
  const nBefore = (await R()).n;
  await g.tap(720 - 112, L.bottomY); // «Edit»
  await g.wait(300);
  g.page.once('dialog', (d) => d.accept());
  y = await rowY((r) => r.mineIdx === 0);
  await g.tap(720 - 36 - 32, y);
  // the confirm opens from a short scene-time delay: poll (slow headless frames)
  for (let i = 0; i < 40; i++) { s = await R(); if (s.n < nBefore) break; await g.wait(250); }
  await g.wait(400);
  s = await R();
  ok(s.n === nBefore - 1, `song removed (${nBefore} → ${s.n})`);
  s = await until((x) => x.playing, 6000);
  ok(s.playing, 'radio still playing after removing a song');
  const stored = await g.eval(async () => (await (await import('/src/radio/store.ts')).listTracks()).length);
  ok(stored === s.n, `removed from IndexedDB too (${stored})`);
  if (SHOTS) await g.shot(`radio-edit${sfx}_2200_en`);

  // ---------------------------------------------------------------- pause → built-in music back
  await g.tap(720 - 112, L.bottomY); // «Done»
  s = await R();
  if (!s.playing) console.error('  (state before pause:', JSON.stringify(s), ')');
  await g.tap(360, L.ctrlY);
  await g.wait(2500);
  s = await R();
  ok(!s.playing && !s.on, 'pause turns the radio off');
  ok(!s.yielded && s.musicGain > 0.3, `built-in music returns (gain=${s.musicGain?.toFixed(3)})`);
} catch (e) {
  failures++;
  console.error('✗ ' + (e?.stack ?? e));
} finally {
  await h.close();
  rmSync(dir, { recursive: true, force: true });
}

// ---------------------------------------------------------------- extra screenshots (separate contexts)
if (SHOTS && !failures) {
  const h2 = await startHarness({ safari: SAFARI });
  try {
    for (const [time, lang] of [['12:00', 'en'], ['22:00', 'ru'], ['22:00', 'en'], ['12:00', 'ru']]) {
      const e = await h2.open('radio', { time, lang });
      await e.shot(`radio-fresh${sfx}_${time.replace(':', '')}_${lang}`);
      await e.page.close();
    }
    const d2 = mkdtempSync(join(tmpdir(), 'radio-e2e-'));
    const files = [
      wav(join(d2, 'Frank Sinatra — Have Yourself a Merry Little Christmas.wav'), 30, 440),
      wav(join(d2, 'ABBA — Happy New Year.wav'), 30, 494),
      wav(join(d2, 'Jingle Bells.wav'), 30, 523),
      wav(join(d2, 'Michael Bublé — It’s Beginning to Look a Lot Like Christmas.wav'), 30, 587),
      wav(join(d2, 'Кабы не было зимы.wav'), 30, 659),
      wav(join(d2, 'Пять минут.wav'), 30, 698),
      wav(join(d2, 'José Feliciano — Feliz Navidad.wav'), 30, 784),
    ];
    for (const [time, lang] of [['12:00', 'ru'], ['22:00', 'ru'], ['12:00', 'en'], ['22:00', 'en']]) {
      const e = await h2.open('radio', { time, lang, reset: '0' });
      if ((await e.eval(async () => (await import('/src/radio/player.ts')).radio.mine.length)) === 0) {
        await e.page.setInputFiles('#radio-file', files);
        await waitTracks(e, files.length);
        await e.wait(4500); // let the "added" toast go
      }
      await e.shot(`radio-songs${sfx}_${time.replace(':', '')}_${lang}`);
      const Lx = await e.eval(() => window.__game.scene.getScene('radio').Lo);
      await e.tap(360, Lx.ctrlY);
      await e.wait(2200);
      await e.shot(`radio-playing${sfx}_${time.replace(':', '')}_${lang}`);
      await e.tap(360, Lx.ctrlY); // pause again so the next page starts quiet
      await e.page.close();
    }
    for (const [time, lang] of [['12:00', 'ru'], ['22:00', 'ru']]) {
      const e = await h2.open('hub', { time, lang, reset: '0' });
      await e.shot(`hub-radio${sfx}_${time.replace(':', '')}_${lang}`);
      await e.page.close();
    }
    rmSync(d2, { recursive: true, force: true });
  } finally {
    await h2.close();
  }
}

if (failures) { console.error(`\n${failures} radio check(s) failed`); process.exitCode = 1; } else console.log('\nradio e2e: all good');
