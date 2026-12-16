/**
 * KID CONTRACT (owned by the Kid agent).
 *
 *   preloadKid(scene)              — queue kid textures (call in a scene's preload()). Idempotent.
 *   createKid(scene, x, y, opts)   — paper-doll kid as a Container, dressed from the save (or opts.override).
 *                                    Origin = feet center. Height ≈ 360 * scale game units.
 *   Kid container methods: wave(), cheer(), lookAt(x), walkTo(x, onDone?), setOutfit(outfit), setBody(body)
 *   createKidPicker(scene, onPick) — boy/girl chooser used by the Start scene.
 *   outfitCatalog, defaultOutfit(body), resolveOutfit(body, outfit), isVariantAvailable(v), variantTexture(id)
 */
import Phaser from 'phaser';
import { audio } from '../core/audio';
import { t } from '../core/i18n';
import type { KidBody, OutfitSlot } from '../core/save';
import { store } from '../core/save';
import { catalog as shopCatalog } from '../core/shop';
import { FOCAL, H, W } from '../core/style';
import { pill } from '../core/ui';
import {
  type Art, type Box, HIP, NECK_Y, RES, SHOULDER, VARIANT_ART, braidsArt, hairBackArt, hairFrontArt, headArt, pantsArt, svgDoc,
} from './art';
import { type FullOutfit, type Outfit, type OutfitVariant, resolveOutfit } from './catalog';

export { outfitCatalog, defaultOutfit, resolveOutfit, variantById, variantsForSlot, SLOTS } from './catalog';
export type { OutfitVariant, Outfit, FullOutfit } from './catalog';

export interface KidOpts {
  scale?: number;
  override?: { body: KidBody; outfit: Partial<Record<OutfitSlot, string>> };
  /** Disable idle life (breathing / blinking / glances). Default true. */
  idle?: boolean;
}

export type Kid = Phaser.GameObjects.Container & {
  wave(): void;
  cheer(onDone?: () => void): void;
  lookAt(x: number): void;
  /** Walk (bobbing) to scene x; faces the direction; calls onDone on arrival. speed in units/s (default 170·scale). */
  walkTo(x: number, onDone?: () => void, speed?: number): void;
  setOutfit(outfit: Partial<Record<OutfitSlot, string>>): void;
  setBody(body: KidBody): void;
  readonly kidBody: KidBody;
  readonly outfit: FullOutfit;
};

// ------------------------------------------------------------------------------------------------
// Textures
// ------------------------------------------------------------------------------------------------

interface Piece { key: string; art: Art }

const BASE = {
  head: headArt(),
  pants: pantsArt(),
  braids: braidsArt(),
  hairBack: { boy: hairBackArt('boy'), girl: hairBackArt('girl') },
  hairFront: { boy: hairFrontArt('boy'), girl: hairFrontArt('girl') },
};

const variantArtCache = new Map<string, ReturnType<(typeof VARIANT_ART)[string]>>();
function variantArt(id: string) {
  let a = variantArtCache.get(id);
  if (!a) variantArtCache.set(id, (a = VARIANT_ART[id]?.() ?? {}));
  return a;
}

type PieceName = 'hat' | 'scarf' | 'mitten' | 'torso' | 'sleeve' | 'boot';
const texKey = (id: string, piece: PieceName) => `kid:${id}:${piece}`;

function allPieces(): Piece[] {
  const out: Piece[] = [
    { key: 'kid:head', art: BASE.head },
    { key: 'kid:pants', art: BASE.pants },
    { key: 'kid:braids', art: BASE.braids },
    { key: 'kid:hairBack:boy', art: BASE.hairBack.boy },
    { key: 'kid:hairBack:girl', art: BASE.hairBack.girl },
    { key: 'kid:hairFront:boy', art: BASE.hairFront.boy },
    { key: 'kid:hairFront:girl', art: BASE.hairFront.girl },
  ];
  for (const id of Object.keys(VARIANT_ART)) {
    const a = variantArt(id);
    for (const [piece, art] of Object.entries(a) as [PieceName, Art][]) out.push({ key: texKey(id, piece), art });
  }
  return out;
}

const b64 = (s: string) => btoa(s);

/** Queue every kid texture on the scene's loader (skips keys that already exist). */
export function preloadKid(scene: Phaser.Scene): void {
  for (const p of allPieces()) {
    if (scene.textures.exists(p.key)) continue;
    scene.load.svg(p.key, 'data:image/svg+xml;base64,' + b64(svgDoc(p.art)));
  }
}

/** Main texture + box for a variant's preview (for Wardrobe / Shop cards). */
export function variantTexture(id: string): { key: string; box: Box; res: number } | null {
  const a = variantArt(id);
  const piece: PieceName | undefined = a.hat ? 'hat' : a.scarf ? 'scarf' : a.torso ? 'torso' : a.mitten ? 'mitten' : a.boot ? 'boot' : undefined;
  if (!piece) return null;
  return { key: texKey(id, piece), box: a[piece]!.box, res: RES };
}

/** A variant is wearable when free or bought (owned under its variant id or via a shop item pointing at it). */
export function isVariantAvailable(v: OutfitVariant): boolean {
  if (v.free || store.owns(v.id)) return true;
  return shopCatalog.some((i) => i.kind === 'outfit' && i.variant === v.id && store.owns(i.id));
}

/** Price shown for a locked variant: the Shop's price if it sells it, else the catalog suggestion. */
export function variantPrice(v: OutfitVariant): number | undefined {
  const item = shopCatalog.find((i) => i.kind === 'outfit' && i.variant === v.id);
  return item?.price ?? v.price;
}

// ------------------------------------------------------------------------------------------------
// The rig
// ------------------------------------------------------------------------------------------------

const INK = FOCAL.ink;
const MOUTH = 0xa8463a;
const ARM_REST = 14;   // degrees outward
const BREATH = 0.014;

function placeImage(img: Phaser.GameObjects.Image, box: Box, dx = 0, dy = 0) {
  img.setOrigin(0, 0).setPosition(box[0] + dx, box[1] + dy).setScale(1 / RES);
}

export function createKid(scene: Phaser.Scene, x: number, y: number, opts: KidOpts = {}): Kid {
  const s = opts.scale ?? 1;
  const src = opts.override ?? store.get().kid ?? { body: 'girl' as KidBody, outfit: {} };
  let body: KidBody = src.body;
  let outfit = resolveOutfit(body, src.outfit);

  const c = scene.add.container(x, y) as Kid;
  c.setScale(s);
  const img = (key: string) => scene.add.image(0, 0, key);

  const shadow = scene.add.ellipse(0, 2, 150, 22, INK, 0.2);
  const rig = scene.add.container(0, 0);

  const mkLeg = (side: -1 | 1) => {
    const leg = scene.add.container(HIP.x * side, HIP.y);
    const pants = img('kid:pants');
    placeImage(pants, BASE.pants.box);
    const boot = img('__DEFAULT');
    leg.add([pants, boot]);
    if (side === 1) leg.scaleX = -1;
    return { leg, boot };
  };
  const mkArm = (side: -1 | 1) => {
    const arm = scene.add.container(SHOULDER.x * side, SHOULDER.y);
    const mitten = img('__DEFAULT');
    const sleeve = img('__DEFAULT');
    arm.add([mitten, sleeve]);
    if (side === 1) arm.scaleX = -1;
    arm.angle = ARM_REST * -side;
    return { arm, mitten, sleeve };
  };
  const L = mkLeg(-1), R = mkLeg(1);
  const AL = mkArm(-1), AR = mkArm(1);
  const torso = img('__DEFAULT');
  const scarf = img('__DEFAULT');

  // head group pivots at the neck so it can tilt a little
  const head = scene.add.container(0, NECK_Y);
  const hy = -NECK_Y;
  const hairBack = img('__DEFAULT');
  const braids = img('kid:braids');
  placeImage(braids, BASE.braids.box, 0, hy);
  const face = img('kid:head');
  placeImage(face, BASE.head.box, 0, hy);
  const eyes = scene.add.container(0, -258 + hy);
  const eyeL = scene.add.ellipse(-22, 0, 13, 16, INK);
  const eyeR = scene.add.ellipse(22, 0, 13, 16, INK);
  const glL = scene.add.circle(-20, -3.5, 2.6, 0xffffff);
  const glR = scene.add.circle(24, -3.5, 2.6, 0xffffff);
  eyes.add([eyeL, eyeR, glL, glR]);
  const mouth = scene.add.graphics({ x: 0, y: -232 + hy });
  const hairFront = img('__DEFAULT');
  const hat = img('__DEFAULT');
  head.add([hairBack, braids, face, eyes, mouth, hairFront, hat]);

  rig.add([L.leg, R.leg, torso, AL.arm, AR.arm, scarf, head]);
  c.add([shadow, rig]);

  // ---------- face ----------
  let mouthOpen = false;
  const drawMouth = () => {
    mouth.clear();
    if (mouthOpen) {
      mouth.fillStyle(MOUTH, 1);
      mouth.slice(0, -3, 10, 0, Math.PI, false);
      mouth.fillPath();
      mouth.fillStyle(0xf28b8b, 1);
      mouth.fillEllipse(0, 3.5, 9, 4);
    } else {
      mouth.lineStyle(3.6, MOUTH, 1);
      mouth.beginPath();
      mouth.arc(0, -7, 9, Math.PI * 0.22, Math.PI * 0.78, false);
      mouth.strokePath();
    }
  };
  const setMouth = (open: boolean) => { mouthOpen = open; drawMouth(); };
  drawMouth();

  // ---------- dressing ----------
  const apply = () => {
    const tex = (id: string, piece: PieceName) => {
      const k = texKey(id, piece);
      return scene.textures.exists(k) ? k : '__MISSING';
    };
    const set = (im: Phaser.GameObjects.Image, id: string, piece: PieceName, dy = 0) => {
      const a = variantArt(id)[piece];
      if (!a) return im.setVisible(false);
      im.setTexture(tex(id, piece)).setVisible(true);
      placeImage(im, a.box, 0, dy);
      return im;
    };
    set(hat, outfit.hat, 'hat', hy);
    set(scarf, outfit.scarf, 'scarf');
    set(torso, outfit.coat, 'torso');
    for (const a of [AL, AR]) { set(a.sleeve, outfit.coat, 'sleeve'); set(a.mitten, outfit.mittens, 'mitten'); }
    for (const l of [L, R]) set(l.boot, outfit.boots, 'boot');
    hairBack.setTexture(`kid:hairBack:${body}`);
    placeImage(hairBack, BASE.hairBack[body].box, 0, hy);
    hairFront.setTexture(`kid:hairFront:${body}`);
    placeImage(hairFront, BASE.hairFront[body].box, 0, hy);
    braids.setVisible(body === 'girl');
  };
  apply();

  // ---------- idle life ----------
  const timers: Phaser.Time.TimerEvent[] = [];
  const tweens: Phaser.Tweens.Tween[] = [];
  let busy = false;      // a gesture (wave/cheer/walk) owns the limbs
  let walking = false;
  let gesture: Phaser.Tweens.TweenChain | null = null;
  if (opts.idle !== false) {
    tweens.push(scene.tweens.add({ targets: rig, scaleY: 1 + BREATH, duration: 1500 + Math.random() * 300, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    tweens.push(scene.tweens.add({ targets: [AL.arm, AR.arm], y: SHOULDER.y - 2, duration: 1600, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' }));
    const blink = () => {
      scene.tweens.add({ targets: eyes, scaleY: 0.1, duration: 70, yoyo: true, ease: 'Sine.easeInOut',
        onComplete: () => { if (Math.random() < 0.2) scene.tweens.add({ targets: eyes, scaleY: 0.1, duration: 70, yoyo: true, delay: 90 }); } });
      timers.push(scene.time.delayedCall(2000 + Math.random() * 3000, blink));
    };
    timers.push(scene.time.delayedCall(800 + Math.random() * 2000, blink));
    const glance = () => {
      if (!busy) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        scene.tweens.add({ targets: eyes, x: dir * 4.5, duration: 260, ease: 'Sine.easeOut', hold: 1100 + Math.random() * 600, yoyo: true });
        scene.tweens.add({ targets: head, angle: dir * 3, duration: 400, ease: 'Sine.easeInOut', hold: 900, yoyo: true });
      }
      timers.push(scene.time.delayedCall(4000 + Math.random() * 5000, glance));
    };
    timers.push(scene.time.delayedCall(2500 + Math.random() * 3000, glance));
  }

  const restArms = (duration = 300) => {
    scene.tweens.add({ targets: AL.arm, angle: ARM_REST, duration, ease: 'Sine.easeOut' });
    scene.tweens.add({ targets: AR.arm, angle: -ARM_REST, duration, ease: 'Sine.easeOut' });
  };

  c.wave = () => {
    if (busy) return;
    busy = true;
    setMouth(true);
    scene.tweens.killTweensOf(AR.arm);
    gesture = scene.tweens.chain({
      targets: AR.arm,
      tweens: [
        { angle: -150, duration: 260, ease: 'Back.easeOut' },
        { angle: -125, duration: 170, ease: 'Sine.easeInOut', yoyo: true, repeat: 2 },
        { angle: -ARM_REST, duration: 320, ease: 'Sine.easeInOut', delay: 60 },
      ],
      onComplete: () => { busy = false; gesture = null; setMouth(false); },
    });
    scene.tweens.add({ targets: head, angle: -4, duration: 300, yoyo: true, hold: 500, ease: 'Sine.easeInOut' });
  };

  c.cheer = (onDone?: () => void) => {
    if (walking) { onDone?.(); return; }
    if (gesture) { gesture.stop(); gesture = null; }
    busy = true;
    setMouth(true);
    audio.play('cheer', { volume: 0.7 }); // throttled in src/audio/index.ts
    scene.tweens.killTweensOf([AL.arm, AR.arm]);
    scene.tweens.add({ targets: AL.arm, angle: 155, duration: 220, ease: 'Back.easeOut' });
    scene.tweens.add({ targets: AR.arm, angle: -155, duration: 220, ease: 'Back.easeOut' });
    scene.tweens.chain({
      targets: rig,
      tweens: [
        { y: -46, duration: 230, ease: 'Sine.easeOut', delay: 60 },
        { y: 0, duration: 200, ease: 'Sine.easeIn' },
        { y: -20, duration: 150, ease: 'Sine.easeOut' },
        { y: 0, duration: 150, ease: 'Sine.easeIn' },
      ],
      onComplete: () => {
        restArms();
        setMouth(false);
        scene.time.delayedCall(300, () => { busy = false; onDone?.(); });
      },
    });
    scene.tweens.add({ targets: shadow, scaleX: 0.75, alpha: 0.5, duration: 230, delay: 60, yoyo: true, ease: 'Sine.easeOut' });
  };

  let facing = 0; // -1 left, 0 front, 1 right
  c.lookAt = (tx: number) => {
    const dir = Math.abs(tx - c.x) < 4 ? 0 : tx < c.x ? -1 : 1;
    if (dir === facing) return;
    facing = dir;
    if (dir !== 0) rig.scaleX = dir; // flip so the scarf tail trails behind
    scene.tweens.add({ targets: eyes, x: dir === 0 ? 0 : 4.5, duration: 200, ease: 'Sine.easeOut' });
  };

  c.walkTo = (tx: number, onDone?: () => void, speed?: number) => {
    scene.tweens.killTweensOf(c);
    const dist = Math.abs(tx - c.x);
    if (dist < 2) { onDone?.(); return; }
    c.lookAt(tx);
    busy = walking = true;
    const v = speed ?? 170 * Math.abs(c.scaleY);
    const duration = (dist / v) * 1000;
    const stepMs = 300;
    scene.tweens.add({
      targets: c, x: tx, duration, ease: 'Linear',
      onUpdate: (tw) => {
        const ph = (tw.elapsed / stepMs) * Math.PI;
        rig.y = -Math.abs(Math.sin(ph)) * 9;
        L.leg.angle = Math.sin(ph) * 14;
        R.leg.angle = -Math.sin(ph) * 14;
        AL.arm.angle = ARM_REST - Math.sin(ph) * 10;
        AR.arm.angle = -ARM_REST - Math.sin(ph) * 10;
      },
      onComplete: () => {
        rig.y = 0; L.leg.angle = 0; R.leg.angle = 0;
        restArms(150);
        busy = walking = false;
        c.lookAt(c.x);
        onDone?.();
      },
    });
  };

  c.setOutfit = (o: Outfit) => {
    outfit = resolveOutfit(body, { ...outfit, ...o });
    apply();
  };
  c.setBody = (b: KidBody) => {
    body = b;
    outfit = resolveOutfit(body, outfit);
    apply();
  };
  Object.defineProperty(c, 'kidBody', { get: () => body });
  Object.defineProperty(c, 'outfit', { get: () => ({ ...outfit }) });

  c.once(Phaser.GameObjects.Events.DESTROY, () => {
    timers.forEach((tm) => tm.remove(false));
    tweens.forEach((tw) => tw.remove());
    scene.tweens.killTweensOf([c, rig, head, eyes, AL.arm, AR.arm, L.leg, R.leg, shadow]);
  });
  return c;
}

// ------------------------------------------------------------------------------------------------
// Start-screen picker
// ------------------------------------------------------------------------------------------------

export function createKidPicker(scene: Phaser.Scene, onPick: (body: KidBody) => void): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0);
  const feetY = Math.round(H * 0.62 + 170);
  const scale = Math.min(1.05, (feetY - H * 0.4) / 380);
  let picked = false;
  const kids: Kid[] = [];
  (['girl', 'boy'] as KidBody[]).forEach((body, i) => {
    const kx = W / 2 + (i ? 150 : -150);
    const k = createKid(scene, kx, feetY, { scale, override: { body, outfit: {} } });
    kids.push(k);
    const name = pill(scene, kx, feetY + 62, t(`kid.${body}`), undefined, { height: 64, fontSize: 28 });
    name.setDepth(0);
    const hit = scene.add.rectangle(kx, feetY - 190 * scale, 250, 420 * scale + 80, 0xffffff, 0.001)
      .setInteractive({ useHandCursor: true });
    hit.on('pointerup', () => {
      if (picked) return;
      picked = true;
      audio.play('pop');
      const other = kids[1 - i];
      scene.tweens.add({ targets: other, scale: other.scaleX * 0.9, y: other.y + 6, duration: 300, ease: 'Sine.easeOut' });
      scene.tweens.add({ targets: name, scale: 1.1, duration: 200, yoyo: true, ease: 'Back.easeOut' });
      k.cheer(() => onPick(body));
    });
    c.add([k, name, hit]);
    // entrance: kids pop in with a little wave
    k.setAlpha(0);
    scene.tweens.add({ targets: k, alpha: 1, duration: 400, delay: 100 + i * 150 });
    scene.time.delayedCall(700 + i * 500, () => { if (!picked) k.wave(); });
  });
  return c;
}
