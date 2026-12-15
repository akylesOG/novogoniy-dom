// Shop play-through. Run: node scripts/e2e/shop.mjs
//  (a) shop with 60 ★: buy a decor item, an outfit (and wear it), an ornament if the catalog has any;
//      stars drop by the prices, items owned, decor auto-enabled in save.decor
//  (b) too-expensive item (reached by drag-scrolling): disabled button, nothing bought
//  (c) hub (no reset) at 12:00 + 22:00 shows the bought decor; gallery with ALL decor enabled
//  (d) wardrobe (no reset): the bought hat is wearable
import { startHarness } from '../lib/harness.mjs';
import assert from 'node:assert/strict';

const h = await startHarness();
const shot = async (g, name) => { const f = `tests/shots/e2e/${name}.png`; await g.page.screenshot({ path: f, timeout: 120000 }); console.log(f); };
async function poll(g, fn, what, ms = 20000, arg) {
  const t0 = Date.now();
  for (;;) {
    const v = await g.eval(fn, arg);
    if (v) return v;
    if (Date.now() - t0 > ms) assert.fail(`timed out waiting for: ${what}`);
    await g.wait(200);
  }
}
const untilSave = (g, pred, what) => poll(g, () => JSON.parse(localStorage.getItem('cozy-ny.save')), what).then(async () => {
  const t0 = Date.now();
  for (;;) {
    const s = await g.save();
    if (pred(s)) return s;
    if (Date.now() - t0 > 20000) assert.fail(`timed out waiting for: ${what} (stars=${s.stars}, owned=${JSON.stringify(s.owned)}, decor=${JSON.stringify(s.decor)})`);
    await g.wait(200);
  }
});

// ---- helpers that read the live Shop scene
const shopState = (g) => g.eval(() => {
  const sc = window.__game.scene.getScene('shop');
  return {
    tab: sc.tab, animating: sc.animating, sheet: !!sc.sheet, scrollY: sc.scrollY, maxScroll: sc.maxScroll,
    gridTop: sc.Lo.gridTop, gridBottom: sc.Lo.gridBottom,
    tabs: sc.tabViews.map((t) => ({ tab: t.tab, x: t.c.x, y: t.c.y })),
    cards: sc.cards.map((c) => ({ id: c.item.id, kind: c.item.kind, price: c.item.price, x: c.x, y: sc.content.y + c.y })),
  };
});
async function selectTab(g, tab) {
  const s = await shopState(g);
  const t = s.tabs.find((v) => v.tab === tab);
  await g.tap(t.x, t.y);
  await poll(g, (k) => window.__game.scene.getScene('shop').tab === k, `tab ${tab}`, 10000, tab);
}
/** Drag the grid until a card is fully visible; returns its screen center. */
async function revealCard(g, id) {
  for (let i = 0; i < 8; i++) {
    const s = await shopState(g);
    const c = s.cards.find((v) => v.id === id);
    assert.ok(c, `card ${id} exists`);
    if (c.y - 145 >= s.gridTop - 2 && c.y + 145 <= s.gridBottom + 2) return c;
    const dir = c.y > s.gridBottom - 145 ? -1 : 1;
    const y0 = (s.gridTop + s.gridBottom) / 2;
    await g.drag([[360, y0], [360, y0 + dir * 120], [360, y0 + dir * 260]], 16, 6);
    await poll(g, () => { const sc = window.__game.scene.getScene('shop'); return Math.abs(sc.vel) < 0.01 && sc.scrollY >= -0.5 && sc.scrollY <= sc.maxScroll + 0.5; }, 'scroll settles', 8000);
  }
  assert.fail(`could not reveal ${id}`);
}
async function openSheet(g, id) {
  const c = await revealCard(g, id);
  await g.tap(c.x, c.y - 60);   // card body (not the bottom button)
  await poll(g, () => { const sc = window.__game.scene.getScene('shop'); const p = sc.sheet?.list[1]; return p && !sc.tweens.isTweening(p); }, `sheet for ${id}`);
}
const sheetButton = (g) => g.eval(() => {
  const sc = window.__game.scene.getScene('shop');
  const panel = sc.sheet.list[1];
  const b = panel.list.find((o) => o.type === 'Container' && o.width === 540);
  return { x: b.x, y: panel.y + b.y };
});
async function buy(g, id) {
  await openSheet(g, id);
  const b = await sheetButton(g);
  await g.tap(b.x, b.y);
  await poll(g, () => { const sc = window.__game.scene.getScene('shop'); return !sc.sheet && !sc.animating; }, `purchase animation for ${id}`);
}

try {
  // ---------- (a) purchases ----------
  const g = await h.open('shop', { time: '12:00', stars: '60', lang: 'ru' });
  let save = await g.save();
  assert.equal(save.stars, 60);
  const catalog = await g.eval(() => window.__game.scene.getScene('shop').itemsFor('ornaments').map((i) => ({ id: i.id, price: i.price })));
  await shot(g, 'shop-open');

  // decor: the wreath (15)
  await selectTab(g, 'decor');
  let s = await shopState(g);
  const wreath = s.cards.find((c) => c.id === 'decor.wreath');
  await openSheet(g, wreath.id);
  await shot(g, 'shop-sheet-buy');
  const b = await sheetButton(g);
  await g.tap(b.x, b.y);
  await g.wait(250);
  await shot(g, 'shop-buy-flight');
  await poll(g, () => { const sc = window.__game.scene.getScene('shop'); return !sc.sheet && !sc.animating; }, 'wreath bought');
  save = await untilSave(g, (x) => x.owned.includes('decor.wreath'), 'wreath owned');
  assert.equal(save.stars, 60 - wreath.price, 'stars decreased by the wreath price');
  assert.ok(save.decor.includes('decor.wreath'), 'bought decor is auto-enabled');
  await g.wait(600);
  await shot(g, 'shop-decor-owned');
  console.log(`✓ decor bought: wreath −${wreath.price} ★`);

  // show/hide toggle on the owned card
  const wc = await revealCard(g, 'decor.wreath');
  await g.tap(wc.x, wc.y + 110);
  await untilSave(g, (x) => !x.decor.includes('decor.wreath'), 'hide decor');
  await g.tap(wc.x, wc.y + 110);
  await untilSave(g, (x) => x.decor.includes('decor.wreath'), 'show decor again');
  console.log('✓ decor show/hide toggle');

  // outfit: green pompom hat (15) → wear it from the card
  await selectTab(g, 'clothes');
  s = await shopState(g);
  const hat = s.cards.find((c) => c.id === 'hat.pompom.green');
  const before = (await g.save()).stars;
  await buy(g, hat.id);
  save = await untilSave(g, (x) => x.owned.includes(hat.id), 'hat owned');
  assert.equal(save.stars, before - hat.price, 'stars decreased by the hat price');
  const hc = await revealCard(g, hat.id);
  await g.tap(hc.x, hc.y + 110);
  save = await untilSave(g, (x) => x.kid?.outfit?.hat === hat.id, 'hat worn');
  await g.wait(500);
  await shot(g, 'shop-clothes');
  console.log(`✓ outfit bought + worn: ${hat.id} −${hat.price} ★`);

  // ornament (only if the tree agent's catalog has some)
  const affordable = catalog.filter((o) => o.price <= save.stars).sort((a, b2) => a.price - b2.price)[0];
  if (affordable) {
    await selectTab(g, 'ornaments');
    const st0 = (await g.save()).stars;
    await buy(g, affordable.id);
    save = await untilSave(g, (x) => x.owned.includes(affordable.id), 'ornament owned');
    assert.equal(save.stars, st0 - affordable.price);
    await g.wait(500);
    await shot(g, 'shop-ornaments');
    console.log(`✓ ornament bought: ${affordable.id} −${affordable.price} ★`);
  } else {
    console.log(`- ornaments: ${catalog.length ? 'none affordable' : 'catalog has no ornaments yet'} — skipped`);
    await selectTab(g, 'ornaments');
    await g.wait(400);
    await shot(g, 'shop-ornaments');
  }

  // ---------- (b) too expensive ----------
  await selectTab(g, 'decor');
  const poorBefore = await g.save();
  await openSheet(g, 'decor.doghouse');        // 45 ★, at the bottom of the list → needs scrolling
  assert.ok(poorBefore.stars < 45, 'test needs a too-expensive item');
  await shot(g, 'shop-sheet-poor');
  const pb = await sheetButton(g);
  await g.tap(pb.x, pb.y);
  await g.wait(800);
  const poorAfter = await g.save();
  assert.equal(poorAfter.stars, poorBefore.stars, 'no stars spent');
  assert.ok(!poorAfter.owned.includes('decor.doghouse'), 'not bought');
  console.log('✓ too expensive: nothing bought');
  await g.page.close();

  // ---------- (c) hub shows the decor ----------
  for (const time of ['12:00', '22:00']) {
    const hub = await h.open('hub', { time, reset: '0', lang: 'ru' });
    const n = await poll(hub, () => window.__game.scene.getScene('hub').children.list.filter((o) => o.texture?.key === 'decor.hub.wreath').length, 'wreath in hub');
    assert.equal(n, 1);
    await hub.wait(1200);
    await shot(hub, `shop-hub-wreath-${time.replace(':', '')}`);
    await hub.page.close();
  }
  console.log('✓ hub draws bought decor');

  // gallery: every decor item owned + enabled
  const all = await h.open('hub', { time: '12:00', reset: '0', lang: 'ru' });
  await all.eval(() => {
    const sv = JSON.parse(localStorage.getItem('cozy-ny.save'));
    const ids = ['decor.flags', 'decor.wreath', 'decor.lantern', 'decor.feeder', 'decor.atticStar', 'decor.sled', 'decor.icicles', 'decor.firLights', 'decor.roofLights', 'decor.doghouse'];
    sv.owned = [...new Set([...sv.owned, ...ids])];
    sv.decor = ids;
    localStorage.setItem('cozy-ny.save', JSON.stringify(sv));
  });
  for (const time of ['12:00', '22:00']) {
    await all.page.goto(`${h.base}?scene=hub&mute=1&lang=ru&time=${time}`);
    await all.waitForScene('hub');
    await all.wait(2000);
    await shot(all, `shop-hub-alldecor-${time.replace(':', '')}`);
  }
  // restore what was actually bought
  await all.eval(() => {
    const sv = JSON.parse(localStorage.getItem('cozy-ny.save'));
    sv.owned = sv.owned.filter((id) => !id.startsWith('decor.') || id === 'decor.wreath');
    sv.decor = ['decor.wreath'];
    localStorage.setItem('cozy-ny.save', JSON.stringify(sv));
  });
  await all.page.close();

  // ---------- (d) wardrobe: bought hat is available ----------
  const w = await h.open('wardrobe', { time: '12:00', reset: '0', lang: 'ru' });
  const L = await w.eval(() => {
    const sc = window.__game.scene.getScene('wardrobe');
    return { cardsY: sc.cardsY, cards: sc.strip.list.map((c) => c.x + sc.strip.x) };
  });
  await w.tap(L.cards[0], L.cardsY);                          // free red hat
  await untilSave(w, (x) => x.kid.outfit.hat === 'hat.pompom.red', 'switch to a free hat');
  await w.wait(400);
  await w.tap(L.cards[3], L.cardsY);                          // the bought green hat
  await untilSave(w, (x) => x.kid.outfit.hat === 'hat.pompom.green', 'bought hat equips in the wardrobe');
  await w.wait(800);
  await shot(w, 'shop-wardrobe-hat');
  console.log('✓ wardrobe: bought hat is wearable');
  await w.page.close();
} finally {
  await h.close();
}
