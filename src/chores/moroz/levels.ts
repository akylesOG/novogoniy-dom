import type { Gift, Kind, LevelDef, Roof } from './sim';

/** The night city: six districts of four windows. Coordinates: 720 wide, y 0 (sky) … 700 (street haze). */
export type DistrictId = 'baker' | 'smoke' | 'cats' | 'wind' | 'bells' | 'river';
export interface District { id: DistrictId; kind?: Kind; levels: LevelDef[] }
const R = (x0: number, x1: number, y: number, o: Partial<Roof> = {}): Roof => ({ x0, x1, y, ...o });

export const DISTRICTS: District[] = [
  { id: 'baker', kind: 'ice', levels: [
    { id: 'b1', roofs: [R(-30, 210, 450), R(500, 750, 460)], start: 70, goal: { x: 645, roof: 1 }, gift: 'box', magic: 900, par: 320, star: [355, 300], hint: 'h.draw' },
    { id: 'b2', roofs: [R(-30, 215, 250), R(455, 750, 570)], start: 70, goal: { x: 650, roof: 1 }, gift: 'box', magic: 900, par: 410, star: [330, 400], hint: 'h.slide' },
    { id: 'b3', roofs: [R(-30, 250, 590), R(330, 408, 500, { f: 26 }), R(492, 750, 410)], start: 70, goal: { x: 655, roof: 2 }, gift: 'box', magic: 880, par: 340, star: [368, 340], hint: 'h.melt' },
    { id: 'b4', roofs: [R(-30, 190, 230), R(520, 750, 400, { dir: -1 }), R(190, 340, 610, { f: 22 })], start: 60, goal: { x: 236, roof: 2 }, gift: 'box', magic: 1000, par: 390, star: [420, 500], secret: [690, 240], hint: 'h.zig' },
  ] },
  { id: 'smoke', kind: 'fluff', levels: [
    { id: 's1', roofs: [R(-30, 215, 460), R(325, 395, 520), R(505, 750, 460)], start: 70, goal: { x: 650, roof: 2 }, gift: 'box', magic: 900, par: 330, heat: [{ x: 360, y: 500, r: 150 }], star: [360, 300], hint: 'h.heat' },
    { id: 's2', roofs: [R(-30, 170, 430), R(325, 395, 650), R(550, 750, 430)], start: 60, goal: { x: 660, roof: 2 }, gift: 'box', magic: 520, par: 215, steam: [{ x: 360, y: 650, w: 170, h: 460 }], star: [360, 250], hint: 'h.steam' },
    { id: 's3', roofs: [R(-30, 230, 600), R(320, 400, 455, { f: 24 }), R(490, 750, 300)], start: 60, goal: { x: 655, roof: 2 }, gift: 'box', magic: 800, par: 310, heat: [{ x: 235, y: 420, r: 80, lamp: true }], star: [430, 230], secret: [95, 330], hint: 'h.fluff' },
    { id: 's4', roofs: [R(-30, 200, 330), R(330, 390, 560), R(500, 750, 450)], start: 60, goal: { x: 650, roof: 2 }, gift: 'tower', magic: 900, par: 340, heat: [{ x: 360, y: 545, r: 130 }], star: [450, 330], hint: 'h.tower' },
  ] },
  { id: 'cats', levels: [
    { id: 'c1', roofs: [R(-30, 175, 440), R(285, 445, 500, { t: 'gable', h: 46 }), R(550, 750, 440)], start: 60, goal: { x: 660, roof: 2 }, gift: 'box', magic: 900, par: 360, cat: { x: 365, roof: 1 }, quiet: true, hint: 'h.cat' },
    { id: 'c2', roofs: [R(-30, 190, 400), R(540, 750, 500)], start: 60, goal: { x: 655, roof: 1 }, gift: 'box', magic: 520, par: 90, lines: [{ ax: 190, ay: 440, bx: 540, by: 520 }], star: [365, 390], pigeons: [130, 400], hint: 'h.wash' },
    { id: 'c3', roofs: [R(-30, 180, 470), R(330, 400, 420, { f: 24 }), R(540, 750, 320)], start: 60, goal: { x: 655, roof: 2 }, gift: 'kitten', magic: 800, par: 360, lines: [{ ax: 180, ay: 590, bx: 540, by: 590 }], star: [470, 200], hint: 'h.kitten' },
    { id: 'c4', roofs: [R(-30, 200, 300), R(300, 420, 520, { t: 'gable', h: 40 }), R(530, 750, 560)], start: 60, goal: { x: 660, roof: 2 }, gift: 'box', magic: 900, par: 350, cat: { x: 610, roof: 2 }, quiet: true, reveller: { x: 360, y: 480, to: [570, 545] }, pigeons: [110, 300], hint: 'h.rev' },
  ] },
  { id: 'wind', kind: 'ring', levels: [
    { id: 'w1', roofs: [R(-30, 200, 450), R(540, 750, 450)], start: 60, goal: { x: 655, roof: 1 }, gift: 'box', magic: 950, par: 370, wind: { dir: -1, on: 3.4, off: 3.2, f: 420 }, star: [370, 310], hint: 'h.wind' },
    { id: 'w2', roofs: [R(-30, 190, 310), R(590, 750, 440)], start: 50, goal: { x: 680, roof: 1 }, gift: 'light', magic: 460, par: 165, wind: { dir: 1, on: 3.4, off: 3, f: 300 }, star: [400, 260], secret: [480, 560], hint: 'h.light' },
    { id: 'w3', roofs: [R(-30, 220, 620), R(285, 500, 660), R(500, 750, 430)], start: 60, goal: { x: 655, roof: 2 }, gift: 'box', magic: 800, par: 330, star: [390, 380], hint: 'h.ring' },
    { id: 'w4', roofs: [R(-30, 170, 600), R(560, 750, 440, { dir: -1 }), R(170, 330, 290, { f: 24 })], start: 50, goal: { x: 220, roof: 2 }, gift: 'box', magic: 1150, par: 500, wind: { dir: 1, on: 2.6, off: 4, f: 340 }, star: [450, 250], pigeons: [660, 440], hint: 'h.zig2' },
  ] },
  { id: 'bells', kind: 'aurora', levels: [
    { id: 'd1', roofs: [R(-30, 170, 480), R(265, 455, 560, { t: 'dome', h: 110 }), R(550, 750, 480)], start: 50, goal: { x: 660, roof: 2 }, gift: 'box', magic: 800, par: 400, star: [360, 310], hint: 'h.dome' },
    { id: 'd2', roofs: [R(-30, 200, 440), R(520, 750, 500)], start: 60, goal: { x: 655, roof: 1 }, gift: 'box', magic: 900, par: 340, bell: { x: 360, y: 300, opens: true }, star: [470, 380], hint: 'h.bell' },
    { id: 'd3', roofs: [R(-30, 180, 400), R(605, 750, 480)], start: 50, goal: { x: 662, roof: 1 }, gift: 'box', magic: 620, par: 365, ledge: { x0: 330, x1: 470, y: 250, pile: { x0: 300, x1: 500, y: 520, t: 'gable', h: 56 } }, star: [400, 170], secret: [250, 640], hint: 'h.ledge' },
    { id: 'd4', roofs: [R(-30, 190, 240), R(540, 750, 440, { dir: -1 }), R(190, 340, 610, { f: 24 })], start: 60, goal: { x: 230, roof: 2 }, gift: 'ball', magic: 1200, par: 420, bell: { x: 400, y: 330 }, star: [470, 520], hint: 'h.ball' },
  ] },
  { id: 'river', levels: [
    { id: 'r1', roofs: [R(-30, 160, 540), R(570, 750, 540)], start: 50, goal: { x: 670, roof: 1 }, gift: 'box', magic: 520, par: 330, water: { x0: 160, x1: 570, y: 625 }, star: [365, 560], hint: 'h.water' },
    { id: 'r2', roofs: [R(-30, 200, 610), R(330, 400, 460, { f: 24 }), R(530, 750, 240)], start: 50, goal: { x: 655, roof: 2 }, gift: 'box', magic: 900, par: 735, heat: [{ x: 365, y: 430, r: 95, lamp: true }], star: [300, 300], secret: [110, 250], hint: 'h.aurora' },
    { id: 'r3', roofs: [R(-30, 170, 470), R(560, 750, 440)], start: 50, goal: { x: 665, roof: 1 }, gift: 'heavy', magic: 950, par: 430, water: { x0: 170, x1: 560, y: 640 }, heat: [{ x: 365, y: 400, r: 74, lamp: true }], star: [365, 540], hint: 'h.heavy' },
    { id: 'r4', roofs: [R(-30, 160, 500), R(560, 750, 580, { dir: -1 }), R(300, 430, 230, { f: 24 })], start: 50, goal: { x: 365, roof: 2 }, gift: 'tower', magic: 1200, par: 590, water: { x0: 160, x1: 560, y: 650 }, wind: { dir: 1, on: 2.2, off: 5, f: 260 }, cat: { x: 660, roof: 1 }, quiet: true, hint: 'h.last' },
  ] },
];
export const LEVELS = DISTRICTS.flatMap((d) => d.levels);
export const KINDS: Kind[] = ['ice', 'fluff', 'ring', 'aurora'];
export const SKY: LevelDef = { id: 'sky', roofs: [R(-30, 750, 690)], start: 120, goal: { x: 9999, roof: 0 }, gift: 'box', magic: 4200, par: 0, sky: true };
/** what may be carried on a second night: some windows only make sense with their own present */
export function giftsFor(l: LevelDef): Gift[] { if (l.gift === 'ball') return ['ball']; const down = l.roofs[0].y < l.roofs[l.goal.roof].y - 60; return (['box', 'kitten', 'heavy', ...(Math.abs(l.roofs[0].y - l.roofs[l.goal.roof].y) < 160 ? ['tower'] : []), ...(l.wind ? [] : ['light']), ...(down && l.goal.x > 500 && !l.cat ? ['ball'] : [])] as Gift[]); }

/** Known ways across, played by the test (scripts/e2e/moroz.mjs --sim). `t` = seconds to wait before the stroke. */
export interface Way { k?: Kind; p: [number, number][]; t?: number; /** wait until she stands on this roof */ on?: number; /** melt what is here first */ m?: [number, number] }
const arc = (x0: number, y0: number, x1: number, y1: number, h: number, n = 14): [number, number][] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - h * 4 * t * (1 - t)]; });
const w = (...p: [number, number][]): Way => ({ p }), as = (k: Kind, q: Way): Way => ({ ...q, k }), at = (t: number, q: Way): Way => ({ ...q, t }), on = (n: number, q: Way, m?: [number, number]): Way => ({ ...q, on: n, m });
export const WAYS: Record<string, Way[][]> = {
  b1: [[{ p: arc(205, 450, 505, 460, 30) }], [w([80, 450], [355, 340], [505, 460])], [w([205, 452], [355, 470]), { p: arc(355, 470, 505, 460, 20) }]],
  b2: [[w([212, 250], [330, 420], [400, 520], [460, 568])], [{ p: arc(212, 250, 458, 570, -60) }]],
  b3: [[w([170, 590], [335, 500]), w([345, 500], [495, 410])], [w([150, 590], [345, 470], [495, 410])], [w([190, 590], [335, 500]), { p: arc(335, 500, 495, 410, 5) }]],
  b4: [[w([185, 230], [340, 310], [525, 400]), on(1, w([525, 400], [430, 500], [335, 610]), [340, 310])], [{ p: arc(185, 230, 525, 400, 20) }, on(1, { p: arc(525, 400, 335, 610, -40) }, [355, 295])]],
  s1: [[{ p: arc(210, 460, 510, 460, 55) }], [as('fluff', w([165, 460], [270, 330], [450, 330], [510, 460]))], [as('fluff', { p: arc(180, 460, 540, 460, 130) })]],
  s2: [[{ p: arc(165, 430, 555, 430, 45) }], [w([165, 430], [275, 420]), w([275, 420], [360, 400], [445, 420]), w([445, 420], [555, 430])]],
  s3: [[as('fluff', w([200, 600], [325, 455])), as('fluff', w([395, 455], [495, 300]))], [as('fluff', w([110, 600], [335, 445], [495, 300]))]],
  s4: [[{ p: arc(195, 330, 505, 450, 20) }], [w([195, 330], [340, 380], [505, 450])]],
  c1: [[{ p: arc(170, 440, 555, 440, 60) }], [as('fluff', { p: arc(170, 440, 292, 495, 0) }), as('fluff', w([290, 497], [365, 446], [440, 497])), as('fluff', w([438, 497], [555, 440]))]],
  c2: [[w([188, 400], [230, 462])], [w([200, 400], [215, 450]), w([500, 520], [545, 500])], [{ p: arc(185, 400, 545, 500, 20) }]],
  c3: [[w([120, 470], [335, 420]), as('fluff', w([395, 420], [545, 320]))], [as('fluff', w([90, 470], [360, 420], [545, 320]))]],
  c4: [[{ p: arc(195, 300, 535, 560, -10) }], [w([195, 300], [310, 510]), w([415, 512], [540, 560])], [w([385, 495], [560, 560]), w([195, 300], [300, 400], [400, 480])]],
  w1: [[{ p: arc(195, 450, 545, 450, 45) }], [as('fluff', { p: arc(195, 450, 545, 450, 45) })]],
  w2: [[w([100, 310], [185, 270], [250, 235])], [{ p: arc(185, 310, 595, 440, 25) }]],
  w3: [[as('ring', w([300, 660], [490, 660]))], [as('fluff', w([190, 620], [330, 500], [505, 430]))], [w([60, 620], [360, 490], [505, 430])]],
  w4: [[w([100, 600], [330, 510], [565, 440]), on(1, w([565, 440], [325, 290]), [330, 510])], [w([100, 600], [340, 500], [565, 440]), on(1, as('fluff', w([565, 440], [325, 290])), [340, 500])]],
  d1: [[{ p: arc(165, 480, 555, 480, 45) }], [w([165, 480], [360, 455], [555, 480])], [as('aurora', w([165, 480], [360, 440], [555, 480]))]],
  d2: [[{ p: arc(195, 440, 525, 500, 40) }, w([330, 250], [390, 250])], [w([340, 300], [400, 290]), { p: arc(195, 440, 525, 500, 25) }]],
  d3: [[w([380, 170], [440, 170]), at(2, w([175, 400], [310, 510])), w([490, 515], [612, 480])], [{ p: arc(175, 400, 612, 480, 60) }]],
  d4: [[w([185, 240], [350, 380], [545, 440]), on(1, w([545, 440], [450, 560], [335, 610]), [350, 380])], [{ p: arc(185, 240, 545, 440, -40) }, on(1, { p: arc(545, 440, 335, 610, -30) }, [365, 380])]],
  r1: [[w([155, 540], [190, 625], [430, 625], [575, 540])], [{ p: arc(155, 540, 575, 540, 50) }], [w([155, 540], [180, 625], [480, 625]), as('fluff', w([480, 625], [575, 540]))]],
  r2: [[as('aurora', w([150, 610], [335, 460])), as('aurora', w([395, 460], [535, 240]))], [as('aurora', w([150, 610], [300, 400], [540, 235]))]],
  r3: [[{ p: arc(165, 470, 565, 440, 62) }], [w([165, 470], [230, 640], [430, 640]), as('fluff', w([430, 640], [565, 440]))]],
  r4: [[{ p: arc(155, 500, 565, 580, 40) }, on(1, as('aurora', w([570, 580], [520, 400], [425, 230])), [360, 480])], [as('fluff', { p: arc(155, 500, 565, 580, 55) }), on(1, as('aurora', w([570, 580], [520, 400], [425, 230])), [360, 485])]],
};
