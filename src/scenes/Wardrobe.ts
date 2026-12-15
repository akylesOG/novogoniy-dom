import Phaser from 'phaser';
import { audio } from '../core/audio';
import { phase } from '../core/clock';
import { markSceneReady } from '../core/debug';
import { lang, registerStrings, scoped, t } from '../core/i18n';
import { Juice } from '../core/juice';
import { uiRows } from '../core/layout';
import type { KidBody, OutfitSlot } from '../core/save';
import { store } from '../core/save';
import { FOCAL, FONT_UI, H, PALETTES, W, hex } from '../core/style';
import { pill, type Pill } from '../core/ui';
import {
  SLOTS, createKid, isVariantAvailable, preloadKid, variantPrice, variantTexture, variantsForSlot,
  type Kid, type OutfitVariant,
} from '../kid';
import { addBackdrop } from '../world';

registerStrings('wardrobe', {
  ru: {
    title: 'Гардероб',
    'slot.hat': 'Шапка', 'slot.scarf': 'Шарф', 'slot.mittens': 'Варежки', 'slot.coat': 'Пальто', 'slot.boots': 'Обувь',
    inShop: 'В лавке',
  },
  en: {
    title: 'Wardrobe',
    'slot.hat': 'Hat', 'slot.scarf': 'Scarf', 'slot.mittens': 'Mittens', 'slot.coat': 'Coat', 'slot.boots': 'Boots',
    inShop: 'In the shop',
  },
});
const tt = scoped('wardrobe');

/** Where each slot sits on the kid (kid-local units) — for the sparkle on change. */
const SLOT_SPOT: Record<OutfitSlot, [number, number]> = {
  hat: [0, -335], scarf: [10, -190], mittens: [-78, -105], coat: [0, -140], boots: [0, -25],
};

const CARD_W = 148, CARD_H = 172, CARD_GAP = 14, TAB_H = 108;

export default class Wardrobe extends Phaser.Scene {
  private kid!: Kid;
  private juice!: Juice;
  private slot: OutfitSlot = 'hat';
  private strip!: Phaser.GameObjects.Container;
  private tabs: { slot: OutfitSlot; bg: Phaser.GameObjects.Graphics; icon: Phaser.GameObjects.Image; txt: Phaser.GameObjects.Text }[] = [];
  private caption!: Pill;
  private toggle: Pill[] = [];
  private dragged = false;
  private cardsY = 0;
  private stripMin = 0;
  private stripMax = 0;

  constructor() { super('wardrobe'); }

  preload(): void { preloadKid(this); }

  create(): void {
    this.juice = new Juice(this);
    this.tabs = [];
    this.toggle = [];
    this.cameras.main.fadeIn(300, 27, 36, 64);
    addBackdrop(this, { kind: 'sky', snow: true });
    const rows = uiRows(this.game);

    // ---- layout (relative to H) ----
    this.cardsY = rows.bottom - CARD_H / 2 - 4;
    const tabsY = this.cardsY - CARD_H / 2 - 18 - TAB_H / 2;
    const captionY = tabsY - TAB_H / 2 - 36;
    const topLimit = rows.top + 92;
    const feetY = captionY - 34;
    const kidH = Math.min(680, (feetY - topLimit) / 1.1);
    const scale = kidH / 360;

    // ---- ground + panel ----
    const pal = PALETTES[phase()];
    const g = this.add.graphics().setDepth(-60);
    g.fillStyle(pal.layers[1], 1).fillEllipse(W * 0.15, feetY + 40, W * 1.1, 160);
    g.fillStyle(pal.snowTint, 1).fillEllipse(W * 0.6, feetY + 70, W * 1.6, 200);
    g.fillRect(0, feetY + 60, W, H);
    const panelTop = tabsY - TAB_H / 2 - 16;
    const pg = this.add.graphics().setDepth(1900);
    pg.fillStyle(FOCAL.ink, 0.38).fillRoundedRect(10, panelTop, W - 20, H - panelTop + 60, 40);

    // ---- kid ----
    const saved = store.get().kid;
    const body: KidBody = saved?.body ?? 'girl';
    this.kid = createKid(this, W / 2, feetY, { scale, override: { body, outfit: saved?.outfit ?? {} } });
    this.kid.setDepth(10);
    const hit = this.add.rectangle(W / 2, feetY - kidH / 2, 260 * scale, kidH, 0xffffff, 0.001).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => { audio.play('pop'); this.kid.wave(); });

    // ---- top bar ----
    pill(this, rows.left + 46, rows.top + 38, '', () => this.scene.start('hub'), { icon: '←', width: 92 });
    this.buildToggle(rows.right, rows.top + 38);

    // ---- caption, tabs, cards ----
    this.caption = pill(this, W / 2, captionY, '', undefined, { height: 60, fontSize: 27, alpha: 0.5 });
    const tabW = (W - 40 - 4 * 10) / 5;
    SLOTS.forEach((slot, i) => {
      const x = 20 + tabW / 2 + i * (tabW + 10);
      const cont = this.add.container(x, tabsY).setDepth(2000);
      const bg = this.add.graphics();
      const icon = this.add.image(0, -16, '__DEFAULT');
      const txt = this.add.text(0, 32, tt(`slot.${slot}`), {
        fontFamily: FONT_UI, fontSize: lang() === 'ru' ? '21px' : '23px', fontStyle: 'bold', color: hex(FOCAL.snow),
      }).setOrigin(0.5);
      cont.add([bg, icon, txt]);
      cont.setSize(tabW, TAB_H).setInteractive({ useHandCursor: true });
      cont.on('pointerup', () => {
        if (this.slot === slot) return;
        audio.play('tap');
        this.juice.pop(cont, 0.08);
        this.selectSlot(slot);
      });
      this.tabs.push({ slot, bg, icon, txt });
      (bg as unknown as { __w: number }).__w = tabW;
    });

    this.strip = this.add.container(0, this.cardsY).setDepth(2000);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { this.dragged = false; (p as unknown as { __sx: number }).__sx = this.strip.x; });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown || Math.abs(p.downY - this.cardsY) > CARD_H / 2 + 20) return;
      const dx = p.x - p.downX;
      if (Math.abs(dx) > 12) this.dragged = true;
      if (this.dragged && this.stripMin < this.stripMax) {
        const sx = (p as unknown as { __sx: number }).__sx;
        this.strip.x = Phaser.Math.Clamp(sx + dx, this.stripMin, this.stripMax);
      }
    });

    this.selectSlot('hat');
    markSceneReady('wardrobe');
  }

  private buildToggle(right: number, y: number): void {
    this.toggle.forEach((p) => p.destroy());
    this.toggle = [];
    const current = this.kid.kidBody;
    const w = lang() === 'ru' ? 160 : 112;
    (['girl', 'boy'] as KidBody[]).forEach((b, i) => {
      const active = b === current;
      const x = right - w / 2 - (1 - i) * (w + 8);
      const p = pill(this, x, y, t(`kid.${b}`), () => this.setBody(b), {
        width: w, height: 76, fontSize: 26,
        fill: active ? FOCAL.cream : FOCAL.ink, alpha: active ? 0.95 : 0.5, textColor: active ? FOCAL.ink : FOCAL.snow,
      });
      this.toggle.push(p);
    });
  }

  private setBody(b: KidBody): void {
    if (this.kid.kidBody === b) return;
    this.kid.setBody(b);
    store.update((s) => {
      if (!s.kid) s.kid = { body: b, outfit: {} };
      s.kid.body = b;
    });
    audio.play('pop');
    this.juice.sparkle(this.kid.x, this.kid.y - 200 * this.kid.scaleY, FOCAL.gold, 12);
    this.kid.cheer();
    const rows = uiRows(this.game);
    this.buildToggle(rows.right, rows.top + 38);
  }

  private selectSlot(slot: OutfitSlot): void {
    this.slot = slot;
    this.refreshTabs();
    this.buildCards();
    this.showCaption();
  }

  private refreshTabs(): void {
    const outfit = this.kid.outfit;
    for (const tab of this.tabs) {
      const w = (tab.bg as unknown as { __w: number }).__w;
      const active = tab.slot === this.slot;
      tab.bg.clear();
      tab.bg.fillStyle(active ? FOCAL.cream : FOCAL.ink, active ? 0.95 : 0.45);
      tab.bg.fillRoundedRect(-w / 2, -TAB_H / 2, w, TAB_H, 26);
      tab.txt.setColor(hex(active ? FOCAL.ink : FOCAL.snow));
      fitPreview(tab.icon, outfit[tab.slot], 70, 54);
    }
  }

  private buildCards(): void {
    this.strip.removeAll(true);
    const list = variantsForSlot(this.slot, this.kid.kidBody);
    const total = list.length * CARD_W + (list.length - 1) * CARD_GAP;
    const avail = W - 40;
    const x0 = total <= avail ? (W - total) / 2 + CARD_W / 2 : 20 + CARD_W / 2;
    this.stripMax = 0;
    this.stripMin = total <= avail ? 0 : avail - total;
    this.strip.x = 0;
    // scroll so the equipped item is visible
    const eqIdx = list.findIndex((v) => v.id === this.kid.outfit[this.slot]);
    if (this.stripMin < 0 && eqIdx >= 0) {
      const ex = x0 + eqIdx * (CARD_W + CARD_GAP);
      if (ex + CARD_W / 2 > W - 20) this.strip.x = Phaser.Math.Clamp(W - 20 - CARD_W / 2 - ex, this.stripMin, 0);
    }
    list.forEach((v, i) => this.strip.add(this.makeCard(v, x0 + i * (CARD_W + CARD_GAP))));
  }

  private makeCard(v: OutfitVariant, x: number): Phaser.GameObjects.Container {
    const card = this.add.container(x, 0);
    const owned = isVariantAvailable(v);
    const equipped = this.kid.outfit[this.slot] === v.id;
    const bg = this.add.graphics();
    if (owned) {
      bg.fillStyle(FOCAL.cream, 0.94).fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 28);
      if (equipped) bg.lineStyle(6, FOCAL.gold, 1).strokeRoundedRect(-CARD_W / 2 + 3, -CARD_H / 2 + 3, CARD_W - 6, CARD_H - 6, 26);
    } else {
      bg.fillStyle(FOCAL.ink, 0.5).fillRoundedRect(-CARD_W / 2, -CARD_H / 2, CARD_W, CARD_H, 28);
    }
    const img = this.add.image(0, owned ? 0 : -14, '__DEFAULT');
    fitPreview(img, v.id, 112, owned ? 124 : 104);
    card.add([bg, img]);
    if (!owned) {
      img.setAlpha(0.4);
      card.add(lockIcon(this, 0, -14));
      const price = variantPrice(v);
      card.add(this.add.text(0, CARD_H / 2 - 28, price ? `★ ${price}` : '★', {
        fontFamily: FONT_UI, fontSize: '28px', fontStyle: 'bold', color: hex(FOCAL.gold),
      }).setOrigin(0.5));
    }
    if (equipped) {
      const tick = this.add.graphics({ x: CARD_W / 2 - 22, y: -CARD_H / 2 + 22 });
      tick.fillStyle(FOCAL.gold, 1).fillCircle(0, 0, 15);
      tick.lineStyle(4, FOCAL.ink, 1).beginPath().moveTo(-7, 0).lineTo(-2, 5).lineTo(7, -5).strokePath();
      card.add(tick);
    }
    card.setSize(CARD_W, CARD_H).setInteractive({ useHandCursor: true });
    card.on('pointerup', () => {
      if (this.dragged) return;
      if (owned) this.equip(v, card); else this.lockedTap(v, card);
    });
    return card;
  }

  private equip(v: OutfitVariant, card: Phaser.GameObjects.Container): void {
    const slot = this.slot;
    if (this.kid.outfit[slot] === v.id) {
      this.juice.pop(card, 0.06);
      audio.play('tap');
      this.kid.wave();
      return;
    }
    this.kid.setOutfit({ [slot]: v.id });
    store.update((s) => {
      if (!s.kid) s.kid = { body: this.kid.kidBody, outfit: {} };
      s.kid.outfit[slot] = v.id;
    });
    audio.play('pop');
    const [lx, ly] = SLOT_SPOT[slot];
    const sc = this.kid.scaleY;
    this.juice.sparkle(this.kid.x + lx * sc, this.kid.y + ly * sc, FOCAL.gold, 10);
    this.juice.squash(this.kid, 0.04);
    const sx = this.strip.x;
    this.refreshTabs();
    this.buildCards();
    this.strip.x = sx;
    this.showCaption();
    const fresh = this.strip.list.find((o) => (o as Phaser.GameObjects.Container).x === card.x) as Phaser.GameObjects.Container | undefined;
    if (fresh) this.juice.pop(fresh, 0.1);
  }

  private lockedTap(v: OutfitVariant, card: Phaser.GameObjects.Container): void {
    audio.play('wrong');
    this.juice.wobble(card, 5);
    const price = variantPrice(v);
    this.showCaption(`${variantName(v)} · ${tt('inShop')}${price ? `  ★ ${price}` : ''}`, true);
  }

  private captionTimer?: Phaser.Time.TimerEvent;
  private showCaption(text?: string, temporary = false): void {
    this.captionTimer?.remove(false);
    const id = this.kid.outfit[this.slot];
    const v = variantsForSlot(this.slot).find((x) => x.id === id);
    this.caption.setLabel(text ?? (v ? variantName(v) : ''));
    this.caption.setAlpha(0);
    this.tweens.add({ targets: this.caption, alpha: 1, duration: 200 });
    if (temporary) this.captionTimer = this.time.delayedCall(2200, () => this.showCaption());
  }
}

function variantName(v: OutfitVariant): string {
  return lang() === 'ru' ? v.nameRu : v.nameEn;
}

/** Put a variant's preview texture into `img`, fitted inside maxW × maxH. */
function fitPreview(img: Phaser.GameObjects.Image, id: string, maxW: number, maxH: number): void {
  const tex = variantTexture(id);
  if (!tex || !img.scene.textures.exists(tex.key)) { img.setVisible(false); return; }
  img.setTexture(tex.key).setVisible(true);
  const fw = img.frame.width, fh = img.frame.height;
  img.setScale(Math.min(maxW / fw, maxH / fh));
}

function lockIcon(scene: Phaser.Scene, x: number, y: number): Phaser.GameObjects.Graphics {
  const g = scene.add.graphics({ x, y });
  g.fillStyle(FOCAL.ink, 0.55).fillCircle(0, 2, 34);
  g.lineStyle(6, FOCAL.snow, 1);
  g.beginPath();
  g.arc(0, -6, 10, Math.PI, 0, false);
  g.strokePath();
  g.fillStyle(FOCAL.snow, 1).fillRoundedRect(-15, -6, 30, 24, 6);
  g.fillStyle(FOCAL.ink, 1).fillCircle(0, 4, 3.5);
  return g;
}
