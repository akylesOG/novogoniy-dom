// Kid + Wardrobe play-through. Run: node scripts/e2e/kid.mjs
//  (a) fresh start → tap to start → pick the boy → hub; save.kid.body === 'boy'
//  (b) wardrobe: tap a hat card → save outfit changes; locked card does not equip; body toggle works
//  (c) outfit gallery: screenshots of many combos for both bodies (tests/shots/e2e/kid-*.png)
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

// Optional args: `pick`, `wardrobe`, `gallery` → run only those parts.
const parts = process.argv.slice(2);
const run = (name) => !parts.length || parts.includes(name);
const h = await startHarness();
// The machine may be busy (software GL, parallel agents): poll instead of fixed sleeps, long screenshot timeouts.
const shot = async (g, name, clip) => { const f = `tests/shots/e2e/${name}.png`; await g.page.screenshot({ path: f, clip, timeout: 120000 }); console.log(f); };
async function until(g, pred, what, ms = 20000) {
  const t0 = Date.now();
  for (;;) {
    const save = await g.save();
    if (pred(save)) return save;
    if (Date.now() - t0 > ms) assert.fail(`timed out waiting for: ${what} (kid = ${JSON.stringify(save?.kid)})`);
    await g.wait(250);
  }
}
try {
  // ---------- (a) pick the boy on the start screen ----------
  if (run('pick')) {
    const g = await h.open('start', { time: '12:00' });
    const H = await g.eval(() => window.__game.scale.height);
    // ?scene=start auto-creates a girl in Boot; wipe it so the picker shows like a real first launch
    await g.eval(() => { const s = JSON.parse(localStorage.getItem('cozy-ny.save')); s.kid = null; localStorage.setItem('cozy-ny.save', JSON.stringify(s)); });
    await g.page.goto(`${h.base}?mute=1&time=12:00`); // no ?scene / ?reset → real first-launch path
    await g.waitForScene('start');
    await g.wait(800);
    assert.equal((await g.save()).kid, null, 'no kid before picking');
    await g.tap(360, H / 2);
    await g.wait(1800);
    await shot(g, 'kid-picker');
    // boy stands at W/2 + 150, feet at H*0.62 + 170 → tap his body
    await g.tap(360 + 150, H * 0.62 + 170 - 160);
    await g.wait(300);
    await shot(g, 'kid-picker-cheer');
    await g.waitForScene('hub', 180000);
    await until(g, (s) => s.kid?.body === 'boy', 'boy saved');
    console.log('✓ picker: boy chosen → hub');
    await g.wait(1500);
    await shot(g, 'kid-hub-boy');
    await g.page.close();
  }

  // ---------- (b) wardrobe interactions ----------
  if (run('wardrobe')) {
    const g = await h.open('wardrobe', { time: '12:00' });
    const H = await g.eval(() => window.__game.scale.height);
    const L = await g.eval(() => {
      const sc = window.__game.scene.getScene('wardrobe');
      return { cardsY: sc.cardsY, cards: sc.strip.list.map((c) => c.x + sc.strip.x) };
    });
    const before = (await g.save()).kid;
    assert.equal(before.body, 'girl');
    // card #2 = 'hat.pompom.blue' (free)
    await g.tap(L.cards[1], L.cardsY);
    await until(g, (s) => s.kid.outfit.hat === 'hat.pompom.blue', 'tapping a free hat equips + saves it');
    // card #3 = ushanka
    await g.tap(L.cards[2], L.cardsY);
    await until(g, (s) => s.kid.outfit.hat === 'hat.ushanka', 'ushanka equipped');
    // card #4 = locked green hat → nothing changes
    await g.tap(L.cards[3], L.cardsY);
    await g.wait(1500);
    assert.equal((await g.save()).kid.outfit.hat, 'hat.ushanka', 'locked hat must not equip');
    await shot(g, 'kid-wardrobe-locked-tap');
    // switch to the coat tab (4th tab) and pick the blue coat? girl default is blue → pick red (card #1)
    const tabsY = L.cardsY - 172 / 2 - 18 - 108 / 2;
    const tabW = (720 - 40 - 40) / 5;
    await g.tap(20 + tabW / 2 + 3 * (tabW + 10), tabsY);
    await g.wait(1500);
    await g.tap(L.cards[0], L.cardsY);
    await until(g, (s) => s.kid.outfit.coat === 'coat.padded.red', 'red coat equipped');
    // body toggle (top-right "boy" pill)
    const top = await g.eval(() => window.__game.scene.getScene('wardrobe').toggle.map((p) => [p.x, p.y]));
    await g.tap(top[1][0], top[1][1]);
    await until(g, (s) => s.kid.body === 'boy', 'body toggled to boy');
    await g.wait(1500);
    await shot(g, 'kid-wardrobe-boy');
    console.log('✓ wardrobe: equip, locked, coat tab, body toggle');

    // a bought item (owned id) becomes wearable: edit the save, reload without reset
    await g.eval(() => { const s = JSON.parse(localStorage.getItem('cozy-ny.save')); s.owned.push('hat.pompom.green'); localStorage.setItem('cozy-ny.save', JSON.stringify(s)); });
    await g.page.goto(`${h.base}?scene=wardrobe&mute=1&time=12:00`);
    await g.waitForScene('wardrobe');
    await g.wait(1500);
    await g.tap(L.cards[3], L.cardsY);
    await until(g, (s) => s.kid.outfit.hat === 'hat.pompom.green', 'owned hat equips');
    console.log('✓ wardrobe: owned item is wearable');
    await g.page.close();
  }

  // ---------- (c) outfit gallery ----------
  if (run('gallery')) {
    const G = { hat: 'hat.pompom.red', scarf: 'scarf.stripe', mittens: 'mittens.red', coat: 'coat.padded.blue', boots: 'boots.valenki.grey' };
    const B = { hat: 'hat.ushanka', scarf: 'scarf.green', mittens: 'mittens.felt', coat: 'coat.padded.red', boots: 'boots.snow' };
    const combos = [
      ['girl', G],
      ['boy', B],
      ['girl', { hat: 'hat.kokoshnik', scarf: 'scarf.blue', coat: 'coat.furcollar', mittens: 'mittens.string', boots: 'boots.valenki.white' }],
      ['boy', { hat: 'hat.earflap', scarf: 'scarf.gold', coat: 'coat.puffer', mittens: 'mittens.red', boots: 'boots.snow' }],
      ['girl', { hat: 'hat.ushanka', scarf: 'scarf.green', coat: 'coat.dublenka', mittens: 'mittens.felt', boots: 'boots.valenki.grey' }],
      ['boy', { hat: 'hat.pompom.green', scarf: 'scarf.stripe', coat: 'coat.dublenka', mittens: 'mittens.string', boots: 'boots.valenki.white' }],
      ['girl', { hat: 'hat.earflap', scarf: 'scarf.gold', coat: 'coat.puffer', mittens: 'mittens.red', boots: 'boots.snow' }],
      ['boy', { hat: 'hat.kokoshnik', scarf: 'scarf.blue', coat: 'coat.furcollar', mittens: 'mittens.felt', boots: 'boots.valenki.grey' }],
      ['girl', { hat: 'hat.pompom.blue', scarf: 'scarf.stripe', coat: 'coat.padded.red', mittens: 'mittens.felt', boots: 'boots.snow' }],
      ['boy', { hat: 'hat.pompom.red', scarf: 'scarf.green', coat: 'coat.padded.blue', mittens: 'mittens.red', boots: 'boots.valenki.grey' }],
    ];
    const g = await h.open('wardrobe', { time: '12:00' });
    await g.wait(2000); // let the camera fade-in finish
    for (let i = 0; i < combos.length; i++) {
      const clip = await g.eval(([b, o]) => {
        const k = window.__game.scene.getScene('wardrobe').kid;
        k.setBody(b);
        k.setOutfit(o);
        const r = window.__game.canvas.getBoundingClientRect();
        const s = r.width / window.__game.scale.width;
        const hgt = 410 * k.scaleY;
        return { x: r.left + (k.x - 150 * k.scaleY) * s, y: r.top + (k.y - hgt) * s, width: 300 * k.scaleY * s, height: (hgt + 20 * k.scaleY) * s };
      }, combos[i]);
      await g.wait(350);
      const f = `tests/shots/e2e/kid-combo-${i}.png`;
      await g.page.screenshot({ path: f, clip, timeout: 120000 });
      console.log(f);
    }
    // kid animations: wave + cheer frames
    await g.eval(() => window.__game.scene.getScene('wardrobe').kid.wave());
    await g.wait(450);
    await shot(g, 'kid-wave');
    await g.eval(() => window.__game.scene.getScene('wardrobe').kid.cheer());
    await g.wait(250);
    await shot(g, 'kid-cheer');
    await g.page.close();
  }
} finally {
  await h.close();
}
