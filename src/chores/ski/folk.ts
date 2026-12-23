import Phaser from 'phaser';
import type { KidBody } from '../../core/save';
import { store } from '../../core/save';
import { resolveOutfit } from '../../kid';
import { RES, VARIANT_ART, braidsArt, dark, hairBackArt, hairFrontArt, headArt, light, pantsArt, svgDoc, type Art, type Box } from '../../kid/art';

/**
 * Who skis here. Extra clothes are drawn in the paper-doll's own frame (see kid/art.ts) and shaded by the same filter,
 * so everybody belongs to one family of dolls; rig.ts then turns them side-on.
 */
export type Who = 'kid' | 'vaska' | 'semyon' | 'baba' | 'uncle' | 'girl' | 'petrovna' | 'moroz';
export interface Layer { key: string; box: Box; dy?: number }
export interface Look { who: Who; back: Layer[]; head: Layer[]; braid?: Layer; torso: Layer[]; sleeve?: Layer; mitten?: Layer; boot?: Layer; pants: Layer; scarf?: Layer; scarfCol: string; ski: number; small?: number; mouth?: { x: number; y: number }; hideMouth?: boolean; pack?: boolean }

const SKIN_SH = '#ecb89c', GREY = '#dfe3ea', GREY_SH = '#b7becb';
const petushok = (): Art => { // the Soviet «cockerel»: a knitted comb from ear to ear
  const c = '#2f5fa8', sh = dark(c, 0.28), w = '#eef2f7', r = '#d8434e';
  return { box: [-80, -386, 160, 112], body: `<path d="M-64 -296 C-70 -352 -44 -380 -8 -381 C38 -382 70 -350 64 -296 Z" fill="${c}"/><path d="M22 -379 C60 -366 70 -336 64 -296 L40 -296 C50 -330 44 -362 22 -379Z" fill="${sh}"/><path d="M-66 -326 Q0 -344 66 -326 L66 -315 Q0 -333 -66 -315Z" fill="${w}"/><path d="M-66 -313 Q0 -331 66 -313 L66 -303 Q0 -321 -66 -303Z" fill="${r}"/><path d="M-58 -350 Q-20 -386 22 -379 Q46 -374 56 -352 Q30 -366 -4 -366 Q-36 -366 -58 -350Z" fill="${w}" opacity="0.9"/><path d="M-70 -308 Q0 -322 70 -308 L70 -290 Q70 -282 60 -282 Q0 -292 -60 -282 Q-70 -282 -70 -290Z" fill="${dark(c, 0.12)}"/>${[-52, -36, -20, -4, 12, 28, 44].map((x) => `<path d="M${x} -308 L${x} -288" stroke="${sh}" stroke-width="3" opacity="0.5"/>`).join('')}` };
};
const beard = (long: boolean): Art => long
  ? { box: [-70, -262, 140, 150], body: `<path d="M-58 -256 C-66 -200 -40 -128 4 -118 C46 -130 66 -200 58 -256 C44 -236 26 -240 0 -238 C-26 -240 -44 -236 -58 -256Z" fill="#f4f7fb"/><path d="M34 -240 C48 -190 30 -140 4 -118 C46 -130 66 -200 58 -256Z" fill="#d5deea"/><path d="M-30 -220 Q-26 -170 -6 -138 M-8 -224 Q-4 -176 2 -140 M16 -222 Q16 -180 10 -146" stroke="#cfd9e6" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-34 -238 Q-16 -252 0 -242 Q16 -252 34 -238 Q18 -226 0 -234 Q-18 -226 -34 -238Z" fill="#fff"/><path d="M-9 -231 Q0 -223 9 -231 Q0 -227 -9 -231Z" fill="#a8463a"/>` }
  : { box: [-62, -262, 124, 72], body: `<path d="M-56 -258 C-58 -222 -34 -198 0 -196 C34 -198 58 -222 56 -258 C44 -240 24 -236 0 -238 C-24 -236 -44 -240 -56 -258Z" fill="${GREY}"/><path d="M36 -240 C36 -218 22 -200 0 -196 C34 -198 58 -222 56 -258Z" fill="${GREY_SH}"/><path d="M-30 -238 Q-14 -250 0 -241 Q14 -250 30 -238 Q14 -228 0 -235 Q-14 -228 -30 -238Z" fill="#f3f5f8"/>` };
const brows = (c: string, up = 0): Art => ({ box: [-50, -292, 100, 30], body: `<path d="M-36 ${-275 - up} Q-24 ${-286 - up} -11 -277" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M36 -275 Q24 -286 11 -277" stroke="${c}" stroke-width="7" fill="none" stroke-linecap="round"/>` });
const moustache = (c: string): Art => ({ box: [-44, -256, 88, 34], body: `<path d="M-38 -230 Q-26 -252 0 -242 Q26 -252 38 -230 Q18 -228 0 -235 Q-18 -228 -38 -230Z" fill="${c}"/>` });
const glasses = (): Art => ({ box: [-50, -284, 100, 52], body: `<circle cx="-22" cy="-258" r="17" fill="#cfe6ff" opacity="0.35"/><circle cx="22" cy="-258" r="17" fill="#cfe6ff" opacity="0.35"/><circle cx="-22" cy="-258" r="17" fill="none" stroke="#5a4636" stroke-width="4"/><circle cx="22" cy="-258" r="17" fill="none" stroke="#5a4636" stroke-width="4"/><path d="M-5 -260 Q0 -265 5 -260" stroke="#5a4636" stroke-width="4" fill="none"/>` });
const freckles = (): Art => ({ box: [-46, -252, 92, 26], body: [[-36, -243], [-28, -239], [-33, -234], [36, -243], [28, -239], [33, -234], [-5, -240], [6, -241]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4" fill="#c98658"/>`).join('') });
const shawl = (c: string, flower: string): Art => {
  const sh = dark(c, 0.2); let fl = '';
  for (const [x, y, s] of [[-44, -322, 1], [-10, -338, 0.9], [28, -330, 1], [54, -300, 0.8], [-62, -286, 0.8], [-30, -214, 0.9], [34, -212, 0.9]]) fl += `<g transform="translate(${x} ${y}) scale(${s})"><circle r="9" fill="${flower}"/><circle r="4" fill="#ffd56a"/><path d="M8 6 Q18 6 16 16 Q8 14 8 6Z" fill="#5f9a62"/></g>`;
  return { box: [-84, -352, 168, 178], body: `<path fill-rule="evenodd" d="M-72 -262 C-84 -330 -44 -348 0 -348 C44 -348 84 -330 72 -262 C70 -226 40 -196 0 -190 C-40 -196 -70 -226 -72 -262Z M-50 -262 C-50 -230 -30 -210 0 -208 C30 -210 50 -230 50 -262 C48 -296 26 -304 0 -304 C-26 -304 -48 -296 -50 -262Z" fill="${c}"/><path d="M40 -340 C84 -326 82 -290 72 -262 C70 -226 40 -196 0 -190 C40 -212 60 -236 58 -264 C58 -300 60 -320 40 -340Z" fill="${sh}" opacity="0.7"/>${fl}<path d="M-10 -200 L-26 -178 L0 -188 L24 -176 L12 -200Z" fill="${sh}"/>` };
};
const olimpiyka = (): Art => { const c = '#2b4f94'; return { box: [-84, -218, 168, 136], body: `<path d="M-38 -206 Q-60 -206 -64 -186 L-74 -104 Q-76 -86 -60 -86 L60 -86 Q76 -86 74 -104 L64 -186 Q60 -206 38 -206Z" fill="${c}"/><path d="M40 -204 Q58 -204 64 -186 L74 -104 Q76 -86 60 -86 L48 -86 Q60 -142 40 -204Z" fill="${dark(c, 0.25)}"/><path d="M-32 -214 L32 -214 L34 -196 L-34 -196Z" fill="${light(c, 0.2)}"/><path d="M-65 -178 L65 -178 L66 -170 L-66 -170Z M-67 -164 L67 -164 L68 -156 L-68 -156Z" fill="#f4f7fb"/><path d="M0 -212 L0 -88" stroke="#dbe3ee" stroke-width="4"/><circle cx="-34" cy="-134" r="11" fill="#d8434e"/><path d="M-34 -142 L-31 -136 L-26 -136 L-30 -132 L-29 -126 L-34 -130 L-39 -126 L-38 -132 L-42 -136 L-37 -136Z" fill="#ffd56a"/><rect x="-74" y="-98" width="148" height="12" rx="6" fill="${dark(c, 0.2)}"/>` }; };
const sleeveArt = (c: string, cuff: string, stripes = false): Art => ({ box: [-22, -16, 44, 94], body: `<path d="M-17 -2 Q-18 -14 0 -14 Q18 -14 17 -2 L16 66 Q16 74 8 74 L-8 74 Q-16 74 -16 66 Z" fill="${c}"/><path d="M6 -13 Q18 -12 17 -2 L16 66 Q16 74 8 74 L4 74 Q10 30 6 -13Z" fill="${dark(c, 0.22)}"/>${stripes ? '<path d="M-7 -14 L-7 62 M1 -14 L1 62" stroke="#f4f7fb" stroke-width="4"/>' : ''}<rect x="-18" y="58" width="36" height="17" rx="8" fill="${cuff}"/>` });
const morozCoat = (): Art => { const c = '#c9303f'; return { box: [-88, -218, 176, 150], body: `<path d="M-38 -206 Q-60 -206 -66 -186 L-82 -84 Q-82 -72 -66 -72 L66 -72 Q82 -72 82 -84 L66 -186 Q60 -206 38 -206Z" fill="${c}"/><path d="M40 -204 Q58 -204 66 -186 L82 -84 Q82 -72 66 -72 L50 -72 Q62 -142 40 -204Z" fill="${dark(c, 0.25)}"/><rect x="-10" y="-206" width="20" height="130" fill="#f6f9fd"/><rect x="-84" y="-92" width="168" height="22" rx="11" fill="#f6f9fd"/><path d="M-50 -208 Q0 -186 50 -208 L58 -186 Q0 -164 -58 -186Z" fill="#f6f9fd"/><rect x="-70" y="-138" width="140" height="13" fill="#f2c14e"/>${[-46, -26, 28, 48].map((x) => `<path d="M${x} -116 l0 14 M${x - 6} -112 l12 7 M${x - 6} -105 l12 -7" stroke="#ffe7b0" stroke-width="2.6" stroke-linecap="round"/>`).join('')}` }; };
const morozHat = (): Art => ({ box: [-80, -388, 160, 118], body: `<path d="M-62 -300 C-64 -372 -30 -384 4 -384 C44 -384 66 -360 62 -300Z" fill="#c9303f"/><path d="M26 -380 C58 -366 66 -340 62 -300 L40 -300 C48 -336 44 -362 26 -380Z" fill="#96202f"/>${[-30, 0, 30].map((x) => `<path d="M${x} -354 l0 22 M${x - 9} -348 l18 11 M${x - 9} -337 l18 -11" stroke="#ffe7b0" stroke-width="3" stroke-linecap="round"/>`).join('')}<rect x="-74" y="-316" width="148" height="34" rx="17" fill="#f6f9fd"/>${[-56, -34, -12, 12, 34, 56].map((x) => `<circle cx="${x}" cy="-286" r="9" fill="#f6f9fd"/>`).join('')}` });
const nose = (): Art => ({ box: [-16, -260, 32, 28], body: `<ellipse cx="0" cy="-246" rx="11" ry="9" fill="#ee9b86"/><ellipse cx="-3" cy="-249" rx="4" ry="3" fill="#fff" opacity="0.4"/>` });
const pants = (c: string): Art => ({ box: [-16, -6, 32, 92], body: `<rect x="-14" y="-4" width="28" height="88" rx="12" fill="${c}"/><rect x="-14" y="-4" width="9" height="88" rx="4.5" fill="${dark(c, 0.25)}"/><path d="M4 0 L4 80" stroke="#f4f7fb" stroke-width="3" opacity="${c === '#2b4f94' ? 1 : 0}"/>` });

const EXTRA: Record<string, () => Art> = {
  petushok, beard: () => beard(false), beardLong: () => beard(true), browsG: () => brows(GREY), browsW: () => brows('#f4f7fb'), browsV: () => brows('#5b3e2c', 7), stache: () => moustache('#5b3e2c'), glasses, freckles,
  shawlR: () => shawl('#c23a4a', '#f6dfe2'), shawlW: () => shawl('#7f6aa8', '#ffd3dd'), olimp: olimpiyka, olimpS: () => sleeveArt('#2b4f94', '#1f3a70', true), morozC: morozCoat, morozS: () => sleeveArt('#c9303f', '#f6f9fd'), morozH: morozHat, nose, pantsO: () => pants('#2b4f94'), pantsM: () => pants('#7d2432'), pantsB: () => pants('#5a4a68'),
};
const cache = new Map<string, Art>();
const extra = (n: string): Art => { let a = cache.get(n); if (!a) cache.set(n, (a = EXTRA[n]())); return a; };

export function preloadFolk(scene: Phaser.Scene): void {
  for (const n of Object.keys(EXTRA)) if (!scene.textures.exists(`ski.f.${n}`)) scene.load.svg(`ski.f.${n}`, 'data:image/svg+xml;base64,' + btoa(svgDoc(extra(n))));
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => { for (const n of Object.keys(EXTRA)) if (scene.textures.exists(`ski.f.${n}`)) scene.textures.remove(`ski.f.${n}`); });
}

type Piece = 'hat' | 'scarf' | 'mitten' | 'torso' | 'sleeve' | 'boot';
const own = (id: string, p: Piece): Layer | undefined => { const a = VARIANT_ART[id]?.()[p]; return a && { key: `kid:${id}:${p}`, box: a.box }; };
const X = (n: string): Layer => ({ key: `ski.f.${n}`, box: extra(n).box });
const def = <T,>(a: (T | undefined)[]): T[] => a.filter((q): q is T => !!q);
const SCARF: Record<string, string> = { 'scarf.stripe': '#d8434e', 'scarf.green': '#3f8a5c', 'scarf.gold': '#e9b23e', 'scarf.blue': '#4f86c6' };

export function lookOf(who: Who): Look {
  const base = (body: KidBody, o: Record<string, string>): Look => {
    const f = resolveOutfit(body, o);
    return {
      who, back: [{ key: `kid:hairBack:${body}`, box: hairBackArt(body).box }], braid: body === 'girl' ? { key: 'kid:braids', box: braidsArt().box } : undefined,
      head: def([{ key: 'kid:head', box: headArt().box }, { key: `kid:hairFront:${body}`, box: hairFrontArt(body).box }, own(f.hat, 'hat')]),
      torso: def([own(f.coat, 'torso')]), sleeve: own(f.coat, 'sleeve'), mitten: own(f.mittens, 'mitten'), boot: own(f.boots, 'boot'), pants: { key: 'kid:pants', box: pantsArt().box }, scarf: own(f.scarf, 'scarf'), scarfCol: SCARF[f.scarf] ?? '#d8434e', ski: 0xd8434e,
    };
  };
  const face: Layer = { key: 'kid:head', box: headArt().box };
  if (who === 'kid') { const k = store.get().kid ?? { body: 'girl' as KidBody, outfit: {} }; return base(k.body, k.outfit as Record<string, string>); }
  if (who === 'vaska') { const l = base('boy', { hat: 'hat.ushanka', coat: 'coat.dublenka', mittens: 'mittens.string', boots: 'boots.valenki.grey', scarf: 'scarf.gold' }); l.head.splice(1, 0, X('freckles'), X('browsV')); l.ski = 0x3f8a5c; return l; }
  if (who === 'uncle') { const l = base('boy', { hat: 'hat.pompom.green', coat: 'coat.puffer', mittens: 'mittens.felt', boots: 'boots.snow', scarf: 'scarf.blue' }); l.head.splice(1, 0, X('browsV'), X('stache')); l.hideMouth = true; l.ski = 0x4f86c6; l.small = 1.08; return l; }
  if (who === 'girl') { const l = base('girl', { hat: 'hat.earflap', coat: 'coat.furcollar', mittens: 'mittens.red', boots: 'boots.valenki.white', scarf: 'scarf.gold' }); l.ski = 0xe9b23e; l.small = 0.86; return l; }
  const l = base('boy', { coat: 'coat.furcollar', boots: 'boots.valenki.grey', mittens: 'mittens.felt', scarf: 'scarf.green' });
  if (who === 'semyon') return { ...l, back: [], head: [face, X('beard'), X('browsG'), X('glasses'), X('petushok')], torso: [X('olimp')], sleeve: X('olimpS'), pants: X('pantsO'), scarf: undefined, ski: 0x8a5a3c, hideMouth: true, small: 1.04, pack: true };
  if (who === 'moroz') return { ...l, back: [], head: [face, X('beardLong'), X('browsW'), X('nose'), X('morozH')], torso: [X('morozC')], sleeve: X('morozS'), pants: X('pantsM'), mitten: own('mittens.red', 'mitten'), scarf: undefined, ski: 0xe9b23e, hideMouth: true, small: 1.22, pack: true };
  return { ...l, back: [], head: [face, X('browsG'), X('glasses'), X(who === 'baba' ? 'shawlR' : 'shawlW')], torso: def([own(who === 'baba' ? 'coat.dublenka' : 'coat.furcollar', 'torso')]), sleeve: own(who === 'baba' ? 'coat.dublenka' : 'coat.furcollar', 'sleeve'), pants: X('pantsB'), scarf: undefined, ski: 0x9c2f5a, small: 0.96 };
}
void SKIN_SH;
export { RES };
