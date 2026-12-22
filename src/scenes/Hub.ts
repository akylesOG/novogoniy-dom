import Phaser from 'phaser';
import { audio } from '../core/audio';
import { dayKey, phase as clockPhase } from '../core/clock';
import { debug, markSceneReady } from '../core/debug';
import { t } from '../core/i18n';
import { uiRows } from '../core/layout';
import { chores, choreKey, homeChores, hubAssets, type ChoreDef } from '../core/registry';
import { store } from '../core/save';
import { applyCinematicLook, addSnowStreaks } from '../core/look';
import { H } from '../core/style';
import { fadeIn, fadeTo, pill } from '../core/ui';
import { createKid, preloadKid } from '../kid';
import { addBackdrop } from '../world';
import { bullfinch, chimneySmoke, clockPendulum, flicker, stoveCat, streetLampLight } from './hub/ambient';
import { addHotspots } from './hub/hotspots';
import { D, drawInterior, drawShell, drawTree, drawWarmLights } from './hub/house';
import { hubLayout, type HubLayout } from './hub/layout';
import { drawGround, drawYardProps, yardDepth } from './hub/yard';

/**
 * HUB — the main screen: a cutaway wooden izba (kitchen + tree room) and its snowy yard in the World landscape.
 * Contract kept:
 *   - scene key 'hub'
 *   - one hotspot per registry chore (skip debugOnly unless ?debug=1); tap → scene.start(choreKey(id))
 *     placement: hub/layout.ts `rects` by chore id, else def.hotspot
 *   - top bar: star balance (live via store.onChange), settings (⚙ → 'settings'); bottom: shop / wardrobe (if those scenes exist)
 *   - draws each chore's hubState() result; marks chores played today with a replay-inviting progress chip (hub/hotspots.ts doneBadge)
 *   - calls markSceneReady('hub') at the end of create()
 */
/**
 * Hub extensions: every src/scenes/hub/ext/*.ts default-exports { preload?(scene), draw(scene, layout) }.
 * Used e.g. by the Shop to place bought decor in the hub — no edits to this file needed.
 */
export interface HubExtension { preload?: (scene: Phaser.Scene) => void; draw: (scene: Phaser.Scene, layout: HubLayout) => void }
const hubExtensions: HubExtension[] = Object.values(
  import.meta.glob<{ default: HubExtension }>('./hub/ext/*.ts', { eager: true }),
).map((m) => m.default).filter(Boolean);

export default class Hub extends Phaser.Scene {
  private leaving = false;

  constructor() { super('hub'); }

  preload(): void {
    preloadKid(this);
    for (const c of chores) c.hubPreload?.(this);
    for (const e of hubExtensions) e.preload?.(this);
    for (const a of hubAssets) {
      if (this.textures.exists(a.key)) continue;
      if (/\.svg(\?|$)/i.test(a.url)) {
        this.load.svg(a.key, a.url, a.width && a.height ? { width: a.width, height: a.height } : { scale: 2 });
      } else {
        this.load.image(a.key, a.url);
      }
    }
  }

  create(): void {
    this.leaving = false;
    const ph = clockPhase();
    const L = hubLayout(H);
    fadeIn(this);

    // landscape top sits a little above the yard so the silhouettes peek out behind the house
    addBackdrop(this, { kind: 'outdoor', snow: true, horizon: Phaser.Math.Clamp(1 - (L.groundY - 170) / H, 0.4, 0.62) });

    // ---- yard + house
    const shoveled = store.isDoneToday('shovel');
    drawGround(this, L, ph, shoveled);
    const props = drawYardProps(this, L, ph, shoveled);
    drawInterior(this, L, ph);
    drawTree(this, L);
    const shell = drawShell(this, L, ph);
    const lights = drawWarmLights(this, L, shell, ph);
    lights.push(...streetLampLight(this, props.lampGlass.x, props.lampGlass.y, ph, yardDepth(L, props.lampGlass.y + 160)));

    // ---- ambient life
    chimneySmoke(this, L, ph);
    flicker(this, lights);
    stoveCat(this, L);
    clockPendulum(this, L);
    bullfinch(this, props.birdPost.x, props.birdPost.y, ph, yardDepth(L, L.fenceY));

    // ---- results of finished chores
    const visible = homeChores().filter((c) => !c.debugOnly || debug.debug);
    this.drawHubStates(L, visible);
    for (const def of visible) {
      try { def.hubDraw?.(this, L); } catch (e) { console.warn('[hub] hubDraw failed', def.id, e); }
    }
    for (const e of hubExtensions) {
      try { e.draw(this, L); } catch (err) { console.warn('[hub] extension failed', err); }
    }

    // ---- kid
    this.spawnKid(L);

    // ---- hotspots
    addHotspots(this, L, visible, (id) => this.openChore(id));

    // ---- UI
    this.buildUi();

    // Left open past midnight (or resumed from the background next morning): redraw for the new day, so the daily
    // chores show as fresh again (done badges, snowman, splats, sparklers go; the tree stays).
    const day = dayKey();
    this.time.addEvent({ delay: 5000, loop: true, callback: () => { if (dayKey() !== day) this.go('hub'); } });

    applyCinematicLook(this, { phase: ph });
    addSnowStreaks(this, { density: 0.8 });

    audio.playMusic('hub');
    markSceneReady('hub');
  }

  private drawHubStates(L: HubLayout, defs: ChoreDef[]): void {
    const save = store.get();
    for (const def of defs) {
      if (!def.hubState) continue;
      let deco;
      try { deco = def.hubState(save, store.isDoneToday(def.id)); } catch (e) { console.warn('[hub] hubState failed', def.id, e); continue; }
      if (!deco) continue;
      if (!this.textures.exists(deco.texture)) { console.warn('[hub] missing hub texture', deco.texture); continue; }
      const indoor = def.room === 'kitchen' || def.room === 'treeRoom';
      const depth = deco.depth ?? (indoor ? D.indoorDeco : yardDepth(L, deco.y + 30));
      this.add.image(deco.x, deco.y, deco.texture).setScale(deco.scale ?? 1).setDepth(depth);
    }
  }

  private spawnKid(L: HubLayout): void {
    const home = L.kidHome;
    const kid = createKid(this, home.x, home.y, { scale: H < 1250 ? 0.34 : H < 1400 ? 0.38 : 0.42 });
    kid.setDepth(yardDepth(L, home.y));
    kid.lookAt(home.x - 100);
    const hit = this.add.zone(home.x, home.y - 72, 110, 150).setDepth(890).setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      if (this.leaving) return;
      audio.play('pop', { volume: 0.4, pitch: 1.4 });
      kid.lookAt(kid.x + 100);
      kid.wave();
    });
    const sync = () => { hit.x = kid.x; };
    this.events.on('update', sync);
    this.events.once('shutdown', () => this.events.off('update', sync));

    const minX = 420, maxX = 560;
    const stroll = () => {
      if (!kid.active) return;
      const dir = kid.x < minX + 40 ? 1 : kid.x > maxX - 40 ? -1 : Math.random() < 0.5 ? -1 : 1;
      const tx = Phaser.Math.Clamp(kid.x + dir * Phaser.Math.Between(40, 90), minX, maxX);
      kid.lookAt(tx);
      const dur = Math.abs(tx - kid.x) * 22;
      this.tweens.add({ targets: kid, x: tx, duration: dur, ease: 'Sine.easeInOut' });
      this.tweens.add({ targets: kid, y: home.y - 5, duration: 170, yoyo: true, repeat: Math.max(0, Math.round(dur / 340) - 1), ease: 'Sine.easeOut' });
      this.time.delayedCall(dur + 300, () => {
        if (!kid.active) return;
        // glance at the house or the gate now and then
        const r = Math.random();
        if (r < 0.45) kid.lookAt(Math.random() < 0.5 ? 0 : 720);
        else if (r < 0.6) kid.wave(); // now and then a little wave to the player
      });
      this.time.delayedCall(dur + Phaser.Math.Between(3500, 7000), stroll);
    };
    this.time.delayedCall(Phaser.Math.Between(2500, 4500), stroll);
  }

  private buildUi(): void {
    const rows = uiRows(this.game);
    pill(this, rows.left + 46, rows.top + 38, '', () => this.go('settings'), { icon: '⚙', width: 92 });
    const starPill = pill(this, rows.right - 80, rows.top + 38, String(store.get().stars), undefined, { icon: '★', width: 160 });
    const off = store.onChange((s) => starPill.setLabel(String(s.stars)));
    this.events.once('shutdown', off);
    const keys = this.scene.manager.keys as Record<string, unknown>;
    if (keys.shop) pill(this, rows.left + 130, rows.bottom, t('ui.shop'), () => this.go('shop'), { width: 240 });
    if (keys.wardrobe) pill(this, rows.right - 130, rows.bottom, t('ui.wardrobe'), () => this.go('wardrobe'), { width: 240 });
  }

  private openChore(id: string): void {
    this.go(choreKey(id));
  }

  private go(key: string): void {
    if (this.leaving) return;
    this.leaving = true;
    fadeTo(this, key);
  }
}
