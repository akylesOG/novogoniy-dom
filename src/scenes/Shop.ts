import Phaser from 'phaser';
import { audio } from '../core/audio';
import { phase as clockPhase } from '../core/clock';
import { markSceneReady } from '../core/debug';
import { lang, registerStrings, scoped } from '../core/i18n';
import { Juice } from '../core/juice';
import { uiRows } from '../core/layout';
import { store } from '../core/save';
import { catalog, type ShopItem } from '../core/shop';
import { EASE, FOCAL, FONT_TITLE, FONT_UI, H, PALETTES, W, hex } from '../core/style';
import { fadeIn, fadeTo, pill, type Pill } from '../core/ui';
import { preloadKid, variantTexture } from '../kid';
import { addLampGlow, applyCinematicLook } from '../core/look';
import { CARD_H, CARD_W, SPOT_Y, ensureUiTextures, shopBackground, shopLayout, type ShopLayout } from './shop/art';

registerStrings('shop', {
  ru: {
    title: 'Лавка',
    'tab.ornaments': 'Ёлочные игрушки',
    'tab.decor': 'Двор и дом',
    'tab.clothes': 'Одежда',
    owned: 'Есть ✓',
    show: 'Показать',
    hide: 'Скрыть',
    wear: 'Надеть',
    worn: 'Надето ✓',
    buy: 'Купить за {n} ★',
    need: 'Нужно ещё {n} ★ — помоги по дому!',
    empty: 'Скоро завезут! Загляни попозже',
    'hint.ornament': 'Будет ждать в коробке у ёлки',
    'hint.topper': 'Для самой макушки ёлки',
    'hint.decor': 'Появится у твоего дома',
    'hint.outfit': 'Надеть можно здесь или в гардеробе',
    yours: 'Уже твоё ✓',
    close: 'Закрыть',
  },
  en: {
    title: 'Shop',
    'tab.ornaments': 'Ornaments',
    'tab.decor': 'Home & yard',
    'tab.clothes': 'Clothes',
    owned: 'Owned ✓',
    show: 'Show',
    hide: 'Hide',
    wear: 'Wear',
    worn: 'Wearing ✓',
    buy: 'Buy for {n} ★',
    need: 'You need {n} more ★ — help around the house!',
    empty: 'New things are coming soon! Come back later',
    'hint.ornament': 'It will wait in the box by the tree',
    'hint.topper': 'For the very top of the tree',
    'hint.decor': 'It will appear at your house',
    'hint.outfit': 'Wear it here or in the wardrobe',
    yours: 'Already yours ✓',
    close: 'Close',
  },
});
const tt = scoped('shop');

type Tab = 'ornaments' | 'decor' | 'clothes';
const TABS: Tab[] = ['ornaments', 'decor', 'clothes'];
const TAB_KINDS: Record<Tab, ShopItem['kind'][]> = { ornaments: ['topper', 'ornament'], decor: ['decor'], clothes: ['outfit'] };
const GAP_X = 18, GAP_Y = 20, PAD_TOP = 22, PAD_BOTTOM = 40;
const COL_X = [0, 1, 2].map((i) => (W - 3 * CARD_W - 2 * GAP_X) / 2 + CARD_W / 2 + i * (CARD_W + GAP_X));

interface Card {
  item: ShopItem;
  c: Phaser.GameObjects.Container;
  preview: Phaser.GameObjects.Image;
  x: number;
  y: number;
}

const itemName = (i: ShopItem) => (lang() === 'ru' ? i.nameRu : i.nameEn);

function previewKey(i: ShopItem): string | undefined {
  if (i.kind === 'outfit') return variantTexture(i.variant)?.key;
  return i.texture;
}

function fit(img: Phaser.GameObjects.Image, key: string | undefined, maxW: number, maxH: number): void {
  if (!key || !img.scene.textures.exists(key)) { img.setVisible(false); return; }
  img.setTexture(key).setVisible(true);
  img.setScale(Math.min(maxW / img.frame.width, maxH / img.frame.height));
}

export default class Shop extends Phaser.Scene {
  private juice!: Juice;
  private Lo!: ShopLayout;
  private tab: Tab = 'decor';
  private tabViews: { tab: Tab; c: Phaser.GameObjects.Container; bg: Phaser.GameObjects.Graphics; txt: Phaser.GameObjects.Text; w: number }[] = [];
  private content!: Phaser.GameObjects.Container;
  private cards: Card[] = [];
  private emptyText?: Phaser.GameObjects.Text;
  private starPill!: Pill;
  private shownStars = 0;
  private animating = false;
  private sheet?: Phaser.GameObjects.Container;
  private leaving = false;
  // scrolling
  private scrollY = 0;
  private maxScroll = 0;
  private vel = 0;
  private drag?: { startY: number; startScroll: number; moved: boolean; lastY: number; lastT: number; card?: Card };

  constructor() { super('shop'); }

  preload(): void {
    preloadKid(this);
    for (const it of catalog) {
      if (it.kind === 'outfit' || this.textures.exists(it.texture)) continue;
      if (/^data:image\/svg|\.svg(\?|$)/i.test(it.url)) this.load.svg(it.texture, it.url, { scale: 2 });
      else this.load.image(it.texture, it.url);
    }
  }

  create(): void {
    this.juice = new Juice(this);
    this.tabViews = [];
    this.cards = [];
    this.sheet = undefined;
    this.leaving = false;
    this.animating = false;
    this.drag = undefined;
    this.vel = 0;
    fadeIn(this);
    ensureUiTextures(this);

    const rows = uiRows(this.game);
    const Lo = (this.Lo = shopLayout(H, rows.top, rows.bottom));
    const ph = clockPhase();

    // ---- static interior (baked) + covers so the scrolling grid slides "behind" the counter
    const bg = shopBackground(this, Lo, ph).setDepth(-10);
    const R = bg.texture.getSourceImage().height / H; // texture px per unit
    shopBackground(this, Lo, ph).setDepth(1500).setCrop(0, 0, W * R, Lo.gridTop * R);
    shopBackground(this, Lo, ph).setDepth(1500).setCrop(0, Lo.gridBottom * R, W * R, (H - Lo.gridBottom) * R);
    this.add.image(0, Lo.gridTop, 'shop.shade').setOrigin(0, 0).setScale(0.5).setDepth(1501);
    this.add.image(0, Lo.gridBottom, 'shop.shade').setOrigin(0, 1).setScale(0.5).setFlipY(true).setAlpha(0.7).setDepth(1501);
    this.windowLife(ph);

    // ---- top bar: back, sign with the title, star balance
    pill(this, rows.left + 46, Lo.topY, '', () => this.go('hub'), { icon: '←', width: 92 });
    const sign = this.add.image(W / 2, Lo.topY + 2, 'shop.sign').setScale(0.5).setDepth(1990);
    this.add.text(W / 2, Lo.topY + 2, tt('title'), {
      fontFamily: FONT_TITLE, fontSize: '54px', color: hex(FOCAL.cream),
      shadow: { offsetX: 0, offsetY: 2, color: 'rgba(40,20,10,0.45)', blur: 4, fill: true },
    }).setOrigin(0.5).setDepth(1991);
    const ropes = this.add.graphics().setDepth(1989);
    ropes.lineStyle(3, 0x5e3b27, 1).lineBetween(W / 2 - 100, 0, W / 2 - 100, sign.y - 30).lineBetween(W / 2 + 100, 0, W / 2 + 100, sign.y - 30);
    this.tweens.add({ targets: sign, angle: { from: -1.2, to: 1.2 }, duration: 2600, yoyo: true, repeat: -1, ease: EASE.soft });

    this.shownStars = store.get().stars;
    this.starPill = pill(this, rows.right - 80, Lo.topY, String(this.shownStars), undefined, { icon: '★', width: 160, alpha: 0.7 });
    const off = store.onChange((s) => {
      if (this.animating) return;
      this.shownStars = s.stars;
      this.starPill.setLabel(String(s.stars));
    });
    this.events.once('shutdown', off);

    // ---- tabs + grid
    this.buildTabs();
    this.content = this.add.container(0, Lo.gridTop).setDepth(1000);
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('shopTab') : null;
    const start: Tab = TABS.includes(q as Tab) ? (q as Tab) : this.itemsFor('ornaments').length ? 'ornaments' : 'decor';
    this.selectTab(start);
    this.wireScrolling();

    // toy-shop window: warm glow behind the glass + lamp over the shelves
    const wn = Lo.window;
    addLampGlow(this, wn.x + wn.w / 2, wn.y + wn.h * 0.55, ph === 'day' ? 0xfff0c0 : 0xffa646, 300, { depth: -9, alpha: ph === 'day' ? 0.4 : 0.8 });
    addLampGlow(this, W * 0.72, Lo.hdrTop + 30, 0xff9a2a, 240, { depth: -9, alpha: 0.6 });
    applyCinematicLook(this, { grain: 0.2 });
    markSceneReady('shop');
  }

  // ------------------------------------------------------------------ header life
  private windowLife(ph: ReturnType<typeof clockPhase>): void {
    const w = this.Lo.window;
    const speed = 34;
    this.add.particles(0, 0, 'dot', {
      x: { min: w.x + 4, max: w.x + w.w - 4 }, y: w.y + 2,
      speedY: { min: speed * 0.6, max: speed }, speedX: { min: -8, max: 8 },
      lifespan: ((w.h - 10) / speed) * 1000,
      scale: { min: 0.1, max: 0.22 }, alpha: { start: 0.95, end: 0.6 },
      frequency: 260, tint: PALETTES[ph].snowTint,
    }).setDepth(1502);
    // warm light: lamp glow over the counter, stronger in the evening
    const glow = PALETTES[ph].windowGlow;
    const lamp = this.add.image(W * 0.66, this.Lo.counterY - 40, 'glow').setTint(FOCAL.warmWindow).setBlendMode(Phaser.BlendModes.ADD)
      .setScale(4.2, 2.2).setAlpha(0.16 + 0.22 * glow).setDepth(1503);
    this.tweens.add({ targets: lamp, alpha: lamp.alpha * 0.82, duration: 2200, yoyo: true, repeat: -1, ease: EASE.soft });
  }

  // ------------------------------------------------------------------ tabs
  private buildTabs(): void {
    const Lo = this.Lo;
    const tw = (W - 40 - 2 * 12) / 3;
    TABS.forEach((tab, i) => {
      const x = 20 + tw / 2 + i * (tw + 12);
      const c = this.add.container(x, Lo.tabsY).setDepth(2000);
      const bg = this.add.graphics();
      const icon = this.add.image(0, -20, '__DEFAULT');
      if (tab === 'ornaments') icon.setTexture('shop.icon.ornament').setScale(0.42);
      else if (tab === 'decor') icon.setTexture('shop.icon.house').setScale(0.42);
      else fit(icon, variantTexture('mittens.red')?.key, 44, 44);
      const txt = this.add.text(0, 30, tt(`tab.${tab}`), {
        fontFamily: FONT_UI, fontSize: lang() === 'ru' ? '22px' : '24px', fontStyle: 'bold', color: hex(FOCAL.snow),
      }).setOrigin(0.5);
      c.add([bg, icon, txt]);
      c.setSize(tw, Lo.tabH).setInteractive({ useHandCursor: true });
      c.on('pointerup', () => {
        if (this.sheet || this.tab === tab) return;
        audio.play('tap');
        this.juice.pop(c, 0.06);
        this.selectTab(tab);
      });
      this.tabViews.push({ tab, c, bg, txt, w: tw });
    });
  }

  private refreshTabs(): void {
    for (const v of this.tabViews) {
      const on = v.tab === this.tab;
      v.bg.clear();
      v.bg.fillStyle(on ? FOCAL.cream : FOCAL.ink, on ? 0.97 : 0.5);
      v.bg.fillRoundedRect(-v.w / 2, -this.Lo.tabH / 2, v.w, this.Lo.tabH, 28);
      if (on) v.bg.lineStyle(4, FOCAL.gold, 1).strokeRoundedRect(-v.w / 2 + 2, -this.Lo.tabH / 2 + 2, v.w - 4, this.Lo.tabH - 4, 26);
      v.txt.setColor(hex(on ? FOCAL.ink : FOCAL.snow));
    }
  }

  private selectTab(tab: Tab): void {
    this.tab = tab;
    this.refreshTabs();
    this.scrollY = 0;
    this.vel = 0;
    this.buildCards();
  }

  private itemsFor(tab: Tab): ShopItem[] {
    const kinds = TAB_KINDS[tab];
    return catalog
      .filter((i) => kinds.includes(i.kind))
      .sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind) || a.price - b.price || a.id.localeCompare(b.id));
  }

  // ------------------------------------------------------------------ cards
  private buildCards(): void {
    this.content.removeAll(true);
    this.emptyText?.destroy();
    this.emptyText = undefined;
    this.cards = [];
    const list = this.itemsFor(this.tab);
    list.forEach((item, i) => {
      const x = COL_X[i % 3];
      const y = PAD_TOP + CARD_H / 2 + Math.floor(i / 3) * (CARD_H + GAP_Y);
      const c = this.add.container(x, y);
      const preview = this.add.image(0, SPOT_Y, '__DEFAULT');
      const card: Card = { item, c, preview, x, y };
      this.drawCard(card);
      this.content.add(c);
      this.cards.push(card);
    });
    const rowsN = Math.ceil(list.length / 3);
    const contentH = PAD_TOP + rowsN * CARD_H + Math.max(0, rowsN - 1) * GAP_Y + PAD_BOTTOM;
    this.maxScroll = Math.max(0, contentH - (this.Lo.gridBottom - this.Lo.gridTop));
    this.scrollY = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    this.applyScroll();
    if (!list.length) {
      this.emptyText = this.add.text(W / 2, (this.Lo.gridTop + this.Lo.gridBottom) / 2 - 40, tt('empty'), {
        fontFamily: FONT_UI, fontSize: '30px', fontStyle: 'bold', color: hex(FOCAL.cream), align: 'center', wordWrap: { width: 520 },
      }).setOrigin(0.5).setDepth(1000).setAlpha(0.9);
    }
  }

  /** (Re)draw a card's contents for the item's current state. */
  private drawCard(card: Card): void {
    const { item, c, preview } = card;
    const old = [...c.list];
    c.removeAll(false);
    for (const o of old) if (o !== preview) o.destroy();
    const owned = store.owns(item.id);
    const bg = this.add.image(0, 2, owned ? 'shop.card.owned' : 'shop.card').setScale(0.5);
    fit(preview, previewKey(item), 140, 126);
    preview.setPosition(0, SPOT_Y);
    const name = this.add.text(0, 42, itemName(item), {
      fontFamily: FONT_UI, fontSize: '21px', fontStyle: 'bold', color: hex(FOCAL.ink), align: 'center',
      wordWrap: { width: 184 }, maxLines: 2, lineSpacing: -3,
    }).setOrigin(0.5);
    c.add([bg, preview, name]);
    const by = CARD_H / 2 - 38;
    const chip = (key: string, label: string, color: number, size = 26) => {
      c.add(this.add.image(0, by, key).setScale(0.5));
      c.add(this.add.text(0, by, label, { fontFamily: FONT_UI, fontSize: `${size}px`, fontStyle: 'bold', color: hex(color) }).setOrigin(0.5));
    };
    const note = (label: string, color: number = FOCAL.pine) =>
      c.add(this.add.text(0, by, label, { fontFamily: FONT_UI, fontSize: '25px', fontStyle: 'bold', color: hex(color) }).setOrigin(0.5));
    if (!owned) {
      const rich = store.get().stars >= item.price;
      chip(rich ? 'shop.chip.price' : 'shop.chip.poor', `★ ${item.price}`, rich ? FOCAL.gold : 0x8c7b6a, 30);
      preview.setAlpha(1);
    } else {
      c.add(this.add.image(CARD_W / 2 - 28, -CARD_H / 2 + 28, 'shop.badge').setScale(0.5));
      if (item.kind === 'decor') {
        const shown = store.get().decor.includes(item.id);
        if (shown) chip('shop.chip.soft', tt('hide'), FOCAL.ink);
        else chip('shop.chip.pine', tt('show'), FOCAL.snow);
        preview.setAlpha(shown ? 1 : 0.55);
      } else if (item.kind === 'outfit') {
        const worn = store.get().kid?.outfit[item.slot] === item.variant;
        if (worn) note(tt('worn'));
        else chip('shop.chip.pine', tt('wear'), FOCAL.snow);
      } else {
        note(tt('owned'));
      }
    }
  }

  private cardAt(x: number, y: number): { card: Card; button: boolean } | undefined {
    const ly = y - this.content.y;
    for (const card of this.cards) {
      if (Math.abs(x - card.x) <= CARD_W / 2 && Math.abs(ly - card.y) <= CARD_H / 2) {
        return { card, button: ly - card.y >= CARD_H / 2 - 92 };
      }
    }
    return undefined;
  }

  // ------------------------------------------------------------------ scrolling (drag + momentum)
  private applyScroll(): void {
    this.content.y = Math.round(this.Lo.gridTop - this.scrollY);
  }

  private inGrid(p: Phaser.Input.Pointer): boolean {
    return p.y >= this.Lo.gridTop && p.y <= this.Lo.gridBottom;
  }

  private wireScrolling(): void {
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.sheet || this.leaving || !this.inGrid(p)) return;
      this.vel = 0;
      const hit = this.cardAt(p.x, p.y);
      this.drag = { startY: p.y, startScroll: this.scrollY, moved: false, lastY: p.y, lastT: this.time.now, card: hit?.card };
      if (hit) {
        this.tweens.killTweensOf(hit.card.c);
        hit.card.c.setScale(0.97);
      }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d || !p.isDown) return;
      const dy = p.y - d.startY;
      if (!d.moved && Math.abs(dy) > 12) {
        d.moved = true;
        if (d.card) this.tweens.add({ targets: d.card.c, scale: 1, duration: 150 });
      }
      if (!d.moved) return;
      let s = d.startScroll - dy;
      if (s < 0) s *= 0.4;
      else if (s > this.maxScroll) s = this.maxScroll + (s - this.maxScroll) * 0.4;
      const now = this.time.now;
      const dt = Math.max(1, now - d.lastT);
      this.vel = Phaser.Math.Linear(this.vel, -(p.y - d.lastY) / dt, 0.6);
      d.lastY = p.y;
      d.lastT = now;
      this.scrollY = s;
      this.applyScroll();
    });
    const end = (p: Phaser.Input.Pointer) => {
      const d = this.drag;
      if (!d) return;
      this.drag = undefined;
      if (d.card) this.tweens.add({ targets: d.card.c, scale: 1, duration: 220, ease: EASE.pop });
      if (d.moved) {
        if (this.time.now - d.lastT > 90) this.vel = 0;
        return;
      }
      this.vel = 0;
      const hit = this.cardAt(p.x, p.y);
      if (hit && hit.card === d.card && this.inGrid(p)) this.onCardTap(hit.card, hit.button);
    };
    this.input.on('pointerup', end);
    this.input.on('pointerupoutside', end);
  }

  update(_t: number, dtRaw: number): void {
    if (this.drag?.moved) return;
    const dt = Math.min(dtRaw, 50);
    let changed = false;
    if (Math.abs(this.vel) > 0.01) {
      this.scrollY += this.vel * dt;
      this.vel *= Math.pow(0.95, dt / 16.7);
      changed = true;
    } else this.vel = 0;
    const target = Phaser.Math.Clamp(this.scrollY, 0, this.maxScroll);
    if (Math.abs(target - this.scrollY) > 0.5) {
      this.scrollY += (target - this.scrollY) * Math.min(1, 0.2 * (dt / 16.7));
      if (Math.abs(target - this.scrollY) > 40) this.vel *= 0.5;
      changed = true;
    } else if (this.scrollY !== target) { this.scrollY = target; changed = true; }
    if (changed) this.applyScroll();
  }

  /** Scroll so a card is fully visible (used before the purchase animation). */
  private ensureVisible(card: Card): void {
    const viewH = this.Lo.gridBottom - this.Lo.gridTop;
    const top = card.y - CARD_H / 2 - 12, bottom = card.y + CARD_H / 2 + 12;
    if (top < this.scrollY) this.scrollY = Math.max(0, top);
    else if (bottom > this.scrollY + viewH) this.scrollY = Math.min(this.maxScroll, bottom - viewH);
    this.vel = 0;
    this.applyScroll();
  }

  // ------------------------------------------------------------------ actions
  private onCardTap(card: Card, onButton: boolean): void {
    const { item } = card;
    if (store.owns(item.id) && onButton && (item.kind === 'decor' || item.kind === 'outfit')) {
      this.ownedAction(card);
      return;
    }
    audio.play('tap');
    this.openSheet(card);
  }

  /** Owned-item button: decor show/hide, outfit wear. */
  private ownedAction(card: Card): void {
    const { item } = card;
    if (item.kind === 'decor') {
      const shown = store.get().decor.includes(item.id);
      store.update((s) => {
        s.decor = shown ? s.decor.filter((d) => d !== item.id) : [...s.decor, item.id];
      });
      audio.play(shown ? 'tap' : 'pop');
      if (!shown) this.juice.sparkle(card.x, this.content.y + card.y + SPOT_Y, FOCAL.gold, 8);
      this.drawCard(card);
      this.juice.pop(card.c, 0.05);
    } else if (item.kind === 'outfit') {
      this.wear(item);
      for (const cd of this.cards) if (cd.item.kind === 'outfit' && cd.item.slot === item.slot) this.drawCard(cd);
      this.juice.sparkle(card.x, this.content.y + card.y + SPOT_Y, FOCAL.gold, 10);
      this.juice.pop(card.c, 0.06);
    }
  }

  private wear(item: Extract<ShopItem, { kind: 'outfit' }>): void {
    store.update((s) => {
      if (!s.kid) s.kid = { body: 'girl', outfit: {} };
      s.kid.outfit[item.slot] = item.variant;
    });
    audio.play('pop');
  }

  private buy(card: Card): void {
    const { item } = card;
    const before = store.get().stars;
    this.animating = true;
    if (!store.buy(item.id, item.price)) {
      this.animating = false;
      audio.play('wrong');
      return;
    }
    if (item.kind === 'decor' && !store.get().decor.includes(item.id)) store.update((s) => { s.decor.push(item.id); });
    this.closeSheet(() => {
      this.ensureVisible(card);
      this.flyStars(card, before, store.get().stars, () => {
        this.animating = false;
        this.shownStars = store.get().stars;
        this.starPill.setLabel(String(this.shownStars));
        for (const cd of this.cards) this.drawCard(cd);   // affordability of the others changed too
        audio.play('ding');
        this.juice.sparkle(card.x, this.content.y + card.y + SPOT_Y, FOCAL.gold, 16);
        this.juice.pop(card.c, 0.1);
      });
    });
  }

  /** Little stars arc from the balance pill into the card while the balance counts down. */
  private flyStars(card: Card, from: number, to: number, done: () => void): void {
    const sx = this.starPill.x - 40, sy = this.starPill.y;
    const tx = card.x, ty = this.content.y + card.y + SPOT_Y;
    const n = Phaser.Math.Clamp(Math.round(card.item.price / 6), 3, 8);
    audio.play('star', { volume: 0.5 });
    const counter = { v: from };
    this.tweens.add({
      targets: counter, v: to, duration: 260 + n * 80,
      onUpdate: () => this.starPill.setLabel(String(Math.round(counter.v))),
    });
    let landed = 0;
    for (let i = 0; i < n; i++) {
      const s = this.add.image(sx, sy, 'star').setTint(FOCAL.gold).setScale(0.42).setDepth(2600).setAlpha(0);
      const cx = (sx + tx) / 2 + Phaser.Math.Between(-140, 60), cy = Math.min(sy, ty) - 60 + Phaser.Math.Between(-40, 40);
      const st = { t: 0 };
      this.tweens.add({
        targets: st, t: 1, delay: i * 80, duration: 560, ease: 'Sine.easeInOut',
        onStart: () => s.setAlpha(1),
        onUpdate: () => {
          const t = st.t, u = 1 - t;
          s.setPosition(u * u * sx + 2 * u * t * cx + t * t * tx, u * u * sy + 2 * u * t * cy + t * t * ty);
          s.setAngle(t * 300).setScale(0.42 - 0.18 * t);
        },
        onComplete: () => {
          s.destroy();
          landed++;
          audio.play('sparkle', { volume: 0.12, pitch: 1 + landed * 0.06 });
          if (landed === n) done();
        },
      });
    }
  }

  // ------------------------------------------------------------------ sheet
  private openSheet(card: Card): void {
    if (this.sheet) return;
    const { item } = card;
    const owned = store.owns(item.id);
    const stars = store.get().stars;
    const sheetH = Math.min(H - 240, 700 + Math.max(0, H - uiRows(this.game).bottom - 48));
    const top = H - sheetH;
    const root = this.add.container(0, 0).setDepth(3000);
    this.sheet = root;

    const shade = this.add.rectangle(W / 2, H / 2, W, H, 0x0d1220, 1).setAlpha(0).setInteractive();
    shade.on('pointerup', () => this.closeSheet());
    root.add(shade);
    this.tweens.add({ targets: shade, alpha: 0.5, duration: 220 });

    const panel = this.add.container(0, top + sheetH);
    root.add(panel);
    const pw = W - 24;
    const bg = this.add.graphics();
    bg.fillStyle(0x2a1a10, 0.3).fillRoundedRect(12, -6, pw, sheetH + 60, 44);
    bg.fillStyle(FOCAL.cream, 1).fillRoundedRect(12, 0, pw, sheetH + 60, 44);
    bg.fillStyle(0xe9dfcc, 1).fillRoundedRect(W / 2 - 40, 14, 80, 8, 4);
    const hitBlock = this.add.zone(W / 2, sheetH / 2, pw, sheetH).setInteractive();
    panel.add([bg, hitBlock]);

    // preview
    const spotY = 196;
    const spot = this.add.graphics();
    spot.fillStyle(owned ? 0xe2ecd8 : 0xf3e6d0, 1).fillCircle(W / 2, spotY, 128);
    spot.fillStyle(0xffffff, 0.45).fillEllipse(W / 2 - 40, spotY - 70, 90, 34);
    const img = this.add.image(W / 2, spotY, '__DEFAULT');
    fit(img, previewKey(item), 230, 210);
    panel.add([spot, img]);
    this.tweens.add({ targets: img, y: spotY - 6, duration: 1600, yoyo: true, repeat: -1, ease: EASE.soft });

    // close ✕
    const close = pill(this, pw - 40, 64, '', () => this.closeSheet(), { icon: '✕', width: 88, height: 88, fill: FOCAL.ink, alpha: 0.12, textColor: FOCAL.ink, fontSize: 34 });
    panel.add(close);

    // texts
    const nameY = spotY + 128 + 54;
    panel.add(this.add.text(W / 2, nameY, itemName(item), {
      fontFamily: FONT_TITLE, fontSize: '58px', color: hex(FOCAL.ink), align: 'center', wordWrap: { width: pw - 80 },
    }).setOrigin(0.5));
    panel.add(this.add.text(W / 2, nameY + 56, owned ? tt('yours') : tt(`hint.${item.kind}`), {
      fontFamily: FONT_UI, fontSize: '26px', fontStyle: owned ? 'bold' : 'normal', color: hex(owned ? FOCAL.pine : 0x7a6a5a), align: 'center', wordWrap: { width: pw - 80 },
    }).setOrigin(0.5));

    // action
    const btnY = sheetH - 96;
    const big = { width: 540, height: 104, fontSize: 34, alpha: 1 };
    if (!owned) {
      if (stars >= item.price) {
        const b = pill(this, W / 2, btnY, tt('buy', { n: item.price }), () => this.buy(card), { ...big, fill: FOCAL.gold, textColor: FOCAL.ink });
        panel.add(b);
        this.tweens.add({ targets: b, scale: 1.03, duration: 900, yoyo: true, repeat: -1, ease: EASE.soft, delay: 600 });
      } else {
        panel.add(pill(this, W / 2, btnY, tt('buy', { n: item.price }), undefined, { ...big, fill: 0xd9ccb6, textColor: 0x9a8a78 }));
        panel.add(this.add.text(W / 2, btnY - 92, tt('need', { n: item.price - stars }), {
          fontFamily: FONT_UI, fontSize: '27px', fontStyle: 'bold', color: hex(FOCAL.tangerine), align: 'center', wordWrap: { width: pw - 100 },
        }).setOrigin(0.5));
      }
    } else if (item.kind === 'decor') {
      const shown = store.get().decor.includes(item.id);
      panel.add(pill(this, W / 2, btnY, tt(shown ? 'hide' : 'show'), () => { this.closeSheet(() => this.ownedAction(card)); }, {
        ...big, fill: shown ? 0xe9dfcc : FOCAL.pine, textColor: shown ? FOCAL.ink : FOCAL.snow,
      }));
    } else if (item.kind === 'outfit' && store.get().kid?.outfit[item.slot] !== item.variant) {
      panel.add(pill(this, W / 2, btnY, tt('wear'), () => { this.closeSheet(() => this.ownedAction(card)); }, { ...big, fill: FOCAL.pine, textColor: FOCAL.snow }));
    } else {
      panel.add(pill(this, W / 2, btnY, tt('close'), () => this.closeSheet(), { ...big, fill: 0xe9dfcc, textColor: FOCAL.ink }));
    }

    this.tweens.add({ targets: panel, y: top, duration: 360, ease: EASE.out });
  }

  private closeSheet(after?: () => void): void {
    const root = this.sheet;
    if (!root || root.getData('closing')) return;
    root.setData('closing', true);
    const [shade, panel] = root.list as [Phaser.GameObjects.Rectangle, Phaser.GameObjects.Container];
    shade.disableInteractive();
    this.tweens.add({ targets: shade, alpha: 0, duration: 200 });
    this.tweens.add({
      targets: panel, y: H + 20, duration: 240, ease: 'Cubic.easeIn',
      onComplete: () => {
        root.destroy();
        this.sheet = undefined;
        after?.();
      },
    });
  }

  private go(key: string): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, key);
  }
}
