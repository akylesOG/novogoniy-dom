/**
 * Kid paper-doll art, authored as SVG strings in ONE shared coordinate system so layers line up exactly.
 *
 * Frames (1 SVG unit = 1 game unit at kid scale 1, kid ≈ 360 tall):
 *   'rig'  — feet center at (0,0), y up is negative. Head, hair, hat, coat torso, scarf.
 *   'arm'  — shoulder pivot at (0,0), arm hangs toward +y. Sleeves + mittens. Drawn for the SCREEN-LEFT arm
 *            (thumb / inner side toward +x); the right arm is the same texture mirrored.
 *   'leg'  — hip pivot at (0,0), leg toward +y, sole at y=96. Drawn for the SCREEN-LEFT leg (toe toward −x).
 *
 * Every piece is rasterized at RES× for crispness (Wardrobe shows the kid at ~2× scale).
 * Style: flat fills + 1 highlight + 1 shadow per part, no outlines; svgDoc() adds soft gradient shading + rim light (STYLE.md §2).
 */

export const RES = 2;

/** [x, y, w, h] in the piece's frame. */
export type Box = [number, number, number, number];
export interface Art { box: Box; body: string }

export const NECK_Y = -205;      // head-group pivot (rig frame)
export const SHOULDER = { x: 50, y: -190 };
export const HIP = { x: 19, y: -96 };

// ---------- color helpers ----------
const toRgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const toHex = (r: number[]) => '#' + r.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a: string, b: string, t: number) => {
  const A = toRgb(a), B = toRgb(b);
  return toHex(A.map((v, i) => v + (B[i] - v) * t));
};
/** Darker shade leaning toward cool ink (never pure black). */
export const dark = (c: string, t = 0.2) => mix(c, '#1d2333', t);
export const light = (c: string, t = 0.25) => mix(c, '#ffffff', t);

/**
 * Painterly volume for every kid piece in ONE filter (look.ts style): a blurred-alpha height map lit from the upper-left
 * gives soft rounded shading (light edges, cool shadow sides), and a thin cool rim catches the moonlight on the right.
 * Flat fills in the art below stay simple; the filter adds the gradient + rim light.
 */
const VOLUME_FILTER = `<filter id="kvol" x="-8%" y="-8%" width="116%" height="116%" color-interpolation-filters="sRGB">
<feGaussianBlur in="SourceAlpha" stdDeviation="5.5" result="hb"/>
<feDiffuseLighting in="hb" surfaceScale="7" diffuseConstant="1.18" lighting-color="#fff6ea" result="lit"><feDistantLight azimuth="235" elevation="58"/></feDiffuseLighting>
<feComposite in="SourceGraphic" in2="lit" operator="arithmetic" k1="1" k2="0" k3="0" k4="0" result="shaded"/>
<feOffset in="SourceAlpha" dx="-2.4" dy="0" result="off"/>
<feComposite in="SourceAlpha" in2="off" operator="out" result="edge"/>
<feGaussianBlur in="edge" stdDeviation="1" result="edgeb"/>
<feFlood flood-color="#cfe0ff" flood-opacity="0.7"/>
<feComposite in2="edgeb" operator="in" result="rim"/>
<feComposite in="rim" in2="SourceAlpha" operator="in" result="rimc"/>
<feMerge><feMergeNode in="shaded"/><feMergeNode in="rimc"/></feMerge>
</filter>`;

export function svgDoc(a: Art): string {
  const [x, y, w, h] = a.box;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w * RES}" height="${h * RES}" viewBox="${x} ${y} ${w} ${h}"><defs>${VOLUME_FILTER}</defs><g filter="url(#kvol)">${a.body}</g></svg>`;
}

const SKIN = '#f8d8c2';
const SKIN_SH = '#ecb89c';
const SNOW = '#f6f8fb';
const SNOW_SH = '#d9e2ee';
const PANTS = '#34405e';

// =====================================================================================
// BASE BODY
// =====================================================================================

export function headArt(): Art {
  return {
    box: [-76, -324, 152, 134],
    body: `
<circle cx="-58" cy="-256" r="13" fill="${SKIN}"/><circle cx="-57" cy="-256" r="6.5" fill="${SKIN_SH}"/>
<circle cx="58" cy="-256" r="13" fill="${SKIN}"/><circle cx="57" cy="-256" r="6.5" fill="${SKIN_SH}"/>
<ellipse cx="0" cy="-262" rx="60" ry="57" fill="${SKIN}"/>
<path d="M46 -292 Q68 -252 28 -210 Q50 -230 54 -262 Q54 -280 46 -292Z" fill="${SKIN_SH}" opacity="0.55"/>
<ellipse cx="-32" cy="-272" rx="14" ry="9" fill="#fff" opacity="0.28"/>
<ellipse cx="-35" cy="-238" rx="12.5" ry="8" fill="#f39a9a" opacity="0.7"/>
<ellipse cx="35" cy="-238" rx="12.5" ry="8" fill="#f39a9a" opacity="0.7"/>
<ellipse cx="0" cy="-245" rx="5" ry="3.6" fill="${SKIN_SH}"/>`,
  };
}

const HAIR = {
  boy: { base: '#6e4428', hi: '#93603c', sh: '#55331f' },
  girl: { base: '#b2603a', hi: '#d0804f', sh: '#8c4728' },
};

export function hairBackArt(body: 'boy' | 'girl'): Art {
  const h = HAIR[body];
  if (body === 'boy') {
    return { box: [-70, -330, 140, 104], body: `<ellipse cx="0" cy="-274" rx="65" ry="50" fill="${h.sh}"/>` };
  }
  return {
    box: [-74, -332, 148, 106],
    body: `<path d="M-66 -272 C-72 -334 72 -334 66 -272 L69 -238 Q60 -228 50 -238 L-50 -238 Q-60 -228 -69 -238 Z" fill="${h.sh}"/>`,
  };
}

export function hairFrontArt(body: 'boy' | 'girl'): Art {
  const h = HAIR[body];
  if (body === 'boy') {
    return {
      box: [-64, -332, 128, 60],
      body: `
<path d="M-58 -292 C-58 -332 58 -332 58 -292 L55 -284 Q47 -274 40 -285 Q32 -270 22 -283 Q12 -268 2 -282 Q-8 -270 -18 -283 Q-28 -272 -37 -285 Q-46 -276 -55 -285 Z" fill="${h.base}"/>
<path d="M-26 -290 Q-18 -300 -6 -296 Q-14 -290 -18 -282 Q-22 -286 -26 -290Z" fill="${h.hi}"/>
<path d="M58 -292 L55 -284 Q47 -274 40 -285 Q44 -296 50 -308 Q58 -300 58 -292Z" fill="${h.sh}" opacity="0.6"/>`,
    };
  }
  return {
    box: [-74, -334, 148, 104],
    body: `
<path d="M-60 -296 Q-70 -262 -63 -236 Q-56 -228 -48 -238 Q-53 -264 -46 -292 Z" fill="${h.base}"/>
<path d="M60 -296 Q70 -262 63 -236 Q56 -228 48 -238 Q53 -264 46 -292 Z" fill="${h.sh}"/>
<path d="M-61 -288 C-60 -334 61 -334 61 -288 Q46 -296 32 -280 Q14 -294 -6 -279 Q-24 -292 -42 -280 Q-52 -286 -61 -276 Z" fill="${h.base}"/>
<path d="M-30 -288 Q-16 -298 -2 -292 Q-14 -288 -20 -282 Q-26 -284 -30 -288Z" fill="${h.hi}"/>`,
  };
}

/** Girl's braids, hanging over the shoulders (drawn between scarf and head). */
export function braidsArt(): Art {
  const h = HAIR.girl;
  const braid = (s: number) => {
    const x = (v: number) => v * s;
    let out = '';
    [[-56, -240], [-59, -222], [-62, -205], [-65, -189]].forEach(([bx, by], i) => {
      out += `<ellipse cx="${x(bx)}" cy="${by}" rx="11" ry="11.5" fill="${i % 2 ? h.base : h.hi}"/>`;
    });
    out += `<path d="M${x(-66)} -180 L${x(-58)} -170 L${x(-74)} -170 Z" fill="${h.base}"/>`;
    out += `<path d="M${x(-67)} -168 Q${x(-60)} -158 ${x(-66)} -154 Q${x(-72)} -158 ${x(-67)} -168Z" fill="${h.base}"/>`;
    // ribbon bow
    out += `<path d="M${x(-66)} -177 L${x(-80)} -186 L${x(-80)} -168 Z" fill="#d8434e"/>`;
    out += `<path d="M${x(-66)} -177 L${x(-52)} -186 L${x(-52)} -168 Z" fill="#c03644"/>`;
    out += `<circle cx="${x(-66)}" cy="-177" r="4.5" fill="#e8626b"/>`;
    return out;
  };
  return { box: [-84, -252, 168, 100], body: braid(1) + braid(-1) };
}

export function pantsArt(): Art {
  return {
    box: [-16, -6, 32, 92],
    body: `<rect x="-14" y="-4" width="28" height="88" rx="12" fill="${PANTS}"/>
<rect x="-14" y="-4" width="9" height="88" rx="4.5" fill="${dark(PANTS, 0.25)}"/>`,
  };
}

// =====================================================================================
// HATS (rig frame). Brim bottom ≈ y −286 at center so the fringe peeks out below.
// =====================================================================================

function cuffPath(top = -312, bot = -282) {
  return `M-70 ${top} Q0 ${top - 12} 70 ${top} L70 ${bot - 10} Q70 ${bot} 60 ${bot} Q0 ${bot - 8} -60 ${bot} Q-70 ${bot} -70 ${bot - 10} Z`;
}

const DOME = 'M-64 -300 C-66 -374 66 -374 64 -300 Z';

function clipped(id: string, d: string, inner: string) {
  return `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${inner}</g>`;
}

function pompomHat(c: string): Art {
  const sh = dark(c, 0.22), hi = light(c, 0.3), cuff = dark(c, 0.1);
  let ribs = '';
  for (let x = -56; x <= 56; x += 14) ribs += `<path d="M${x} ${-313 + Math.abs(x) * 0.05} L${x} ${-288 + Math.abs(x) * 0.08}" stroke="${dark(c, 0.3)}" stroke-width="3" stroke-linecap="round" opacity="0.45"/>`;
  return {
    box: [-74, -392, 148, 114],
    body: `
<path d="${DOME}" fill="${c}"/>
${clipped('d', DOME, `<ellipse cx="62" cy="-312" rx="34" ry="56" fill="${sh}"/>
<path d="M-70 -330 Q0 -346 70 -330 L70 -318 Q0 -334 -70 -318 Z" fill="${SNOW}"/>
<ellipse cx="-30" cy="-344" rx="14" ry="6" fill="${hi}" opacity="0.8"/>`)}
<path d="${cuffPath()}" fill="${cuff}"/>${ribs}
<circle cx="0" cy="-366" r="21" fill="${SNOW}"/>
<path d="M14 -380 A21 21 0 0 1 2 -345 A18 18 0 0 0 14 -380Z" fill="${SNOW_SH}"/>
<circle cx="-7" cy="-373" r="6" fill="#fff"/>`,
  };
}

function ushanka(): Art {
  const fur = '#9c7457', furSh = '#7c5a42', furHi = '#b9927147', top = '#5b3e2c';
  let tufts = '';
  [[-50, -320], [-30, -300], [-8, -322], [16, -302], [38, -322], [52, -302]].forEach(([x, y]) => {
    tufts += `<path d="M${x - 6} ${y + 4} Q${x} ${y - 6} ${x + 6} ${y + 4}" stroke="#b99271" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  });
  return {
    box: [-80, -352, 160, 160],
    body: `
<path d="M-60 -302 C-62 -360 62 -360 60 -302 Z" fill="${top}"/>
<ellipse cx="-22" cy="-338" rx="15" ry="6" fill="#74523c"/>
<path d="M-58 -228 Q-60 -214 -54 -204" stroke="${furSh}" stroke-width="4" fill="none" stroke-linecap="round"/>
<path d="M58 -228 Q60 -214 54 -204" stroke="${furSh}" stroke-width="4" fill="none" stroke-linecap="round"/>
<circle cx="-54" cy="-202" r="4.5" fill="${furSh}"/><circle cx="54" cy="-202" r="4.5" fill="${furSh}"/>
<path d="M-75 -304 L-43 -304 L-43 -250 Q-43 -228 -59 -228 Q-75 -228 -75 -250 Z" fill="${fur}"/>
<path d="M75 -304 L43 -304 L43 -250 Q43 -228 59 -228 Q75 -228 75 -250 Z" fill="${furSh}"/>
<rect x="-72" y="-334" width="144" height="48" rx="24" fill="${fur}"/>
<path d="M30 -334 L48 -334 Q72 -334 72 -310 Q72 -286 48 -286 L36 -286 Q50 -310 30 -334Z" fill="${furSh}"/>
<ellipse cx="-40" cy="-322" rx="16" ry="5" fill="${furHi}"/>${tufts}`,
  };
}

function earflapHat(): Art {
  const cream = '#f6ead2', creamSh = '#e0cfb0', red = '#d8434e', redSh = '#b5323e';
  let zig = 'M-70 -328';
  for (let i = 0; i <= 14; i++) zig += ` L${-70 + i * 10} ${i % 2 ? -338 : -326}`;
  zig += ' L70 -318';
  for (let i = 14; i >= 0; i--) zig += ` L${-70 + i * 10} ${i % 2 ? -326 : -314}`;
  zig += 'Z';
  return {
    box: [-82, -380, 164, 194],
    body: `
<path d="M-56 -238 Q-58 -218 -56 -200" stroke="${cream}" stroke-width="6" fill="none" stroke-linecap="round"/>
<path d="M56 -238 Q58 -218 56 -200" stroke="${creamSh}" stroke-width="6" fill="none" stroke-linecap="round"/>
<circle cx="-56" cy="-196" r="9" fill="${red}"/><circle cx="56" cy="-196" r="9" fill="${redSh}"/>
<path d="M-72 -302 L-42 -302 Q-40 -252 -56 -238 Q-72 -250 -72 -302 Z" fill="${cream}"/>
<path d="M72 -302 L42 -302 Q40 -252 56 -238 Q72 -250 72 -302 Z" fill="${creamSh}"/>
<path d="${DOME}" fill="${cream}"/>
${clipped('d', DOME, `<ellipse cx="62" cy="-312" rx="34" ry="56" fill="${creamSh}"/><path d="${zig}" fill="${red}"/>`)}
<path d="${cuffPath(-308, -284)}" fill="${red}"/>
${[-48, -24, 0, 24, 48].map((x) => `<circle cx="${x}" cy="-294" r="3.5" fill="${cream}"/>`).join('')}
<circle cx="0" cy="-362" r="13" fill="${red}"/><circle cx="-4" cy="-366" r="4" fill="#e8727a"/>`,
  };
}

function kokoshnik(): Art {
  const blue = '#79ade0', blueIn = '#a3cbef', gold = '#f2c14e';
  let dots = '';
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (0.1 + 0.8 * (i / 12));
    dots += `<circle cx="${(-Math.cos(a) * 58).toFixed(1)}" cy="${(-300 - Math.sin(a) * 82).toFixed(1)}" r="3.6" fill="${gold}"/>`;
  }
  let flake = '';
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const x2 = (Math.cos(a) * 17).toFixed(1), y2 = (-342 + Math.sin(a) * 17).toFixed(1);
    flake += `<path d="M0 -342 L${x2} ${y2}" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/>`;
    flake += `<circle cx="${x2}" cy="${y2}" r="3.2" fill="#fff"/>`;
  }
  let fluff = '';
  for (let x = -60; x <= 60; x += 15) fluff += `<circle cx="${x}" cy="${-285 - Math.abs(x) * 0.02}" r="8" fill="${SNOW}"/>`;
  return {
    box: [-82, -398, 164, 124],
    body: `
<path d="M-66 -300 C-72 -352 -46 -394 0 -396 C46 -394 72 -352 66 -300 Z" fill="${blue}"/>
<path d="M-50 -306 C-55 -346 -36 -380 0 -382 C36 -380 55 -346 50 -306 Z" fill="${blueIn}"/>
<path d="M22 -378 C46 -366 56 -340 50 -306 L38 -306 C42 -336 38 -360 22 -378Z" fill="${blue}" opacity="0.55"/>
${dots}${flake}<circle cx="0" cy="-342" r="5" fill="${gold}"/>
<path d="${cuffPath(-314, -284)}" fill="${SNOW}"/>${fluff}
<circle cx="-67" cy="-286" r="11" fill="${SNOW}"/><circle cx="67" cy="-286" r="11" fill="${SNOW_SH}"/>`,
  };
}

// =====================================================================================
// SCARVES (rig frame). Wrap around the neck + one tail on the screen-right side, over the coat.
// =====================================================================================

const WRAP = 'M-48 -208 Q0 -196 48 -208 Q58 -196 50 -182 Q0 -170 -50 -182 Q-58 -196 -48 -208 Z';

function scarf(c: string, opts: { tailEnd?: number; stripe?: string; dots?: string; ribs?: boolean; tassels?: boolean }): Art {
  const sh = dark(c, 0.22), hi = light(c, 0.3);
  const end = opts.tailEnd ?? -124;
  const tail = `M14 -188 L40 -188 L45 ${end} L19 ${end + 2} Z`;
  const tail2 = `M32 -188 L54 -186 L64 ${end + 30} L40 ${end + 26} Z`;
  const lerpX = (a: number, b: number, y: number) => a + (b - a) * ((y + 188) / (end + 188));
  let deco = '';
  if (opts.stripe) {
    for (const x of [-34, -14, 6]) deco += `<path d="M${x} ${-205 + Math.abs(x) * 0.08} L${x + 9} ${-205 + Math.abs(x) * 0.08} L${x + 9} ${-176 - Math.abs(x) * 0.12} L${x} ${-176 - Math.abs(x) * 0.12} Z" fill="${opts.stripe}"/>`;
    for (let k = 0; k < 3; k++) {
      const y1 = -176 + k * ((end + 176) / 3) + 6, y2 = y1 + 9;
      deco += `<path d="M${lerpX(14, 19, y1)} ${y1} L${lerpX(40, 45, y1)} ${y1} L${lerpX(40, 45, y2)} ${y2} L${lerpX(14, 19, y2)} ${y2} Z" fill="${opts.stripe}"/>`;
    }
  }
  if (opts.ribs) {
    for (let x = -40; x <= 40; x += 10) deco += `<path d="M${x} ${-200 + Math.abs(x) * 0.12} L${x} ${-184 - Math.abs(x) * 0.08}" stroke="${sh}" stroke-width="2.5" opacity="0.5" stroke-linecap="round"/>`;
    for (let y = -172; y < end; y += 10) deco += `<path d="M${lerpX(17, 22, y)} ${y} L${lerpX(37, 42, y)} ${y}" stroke="${sh}" stroke-width="2.5" opacity="0.5" stroke-linecap="round"/>`;
  }
  if (opts.dots) {
    [[-34, -194], [-14, -190], [6, -192], [-24, -184], [28, -170], [24, -152], [34, -140], [28, -128]]
      .filter(([, y]) => y < end - 4 || y < -150)
      .forEach(([x, y]) => (deco += `<circle cx="${x}" cy="${y}" r="3" fill="${opts.dots}"/>`));
  }
  let fringe = '';
  if (opts.tassels) {
    for (const x of [20, 27, 34, 41]) fringe += `<path d="M${x} ${end} L${x + 1} ${end + 14}" stroke="${c}" stroke-width="4" stroke-linecap="round"/><circle cx="${x + 1}" cy="${end + 17}" r="4.5" fill="${sh}"/>`;
  } else {
    for (const x of [21, 27, 33, 39]) fringe += `<path d="M${x} ${end} L${x + 1} ${end + 10}" stroke="${opts.stripe ?? sh}" stroke-width="3.5" stroke-linecap="round"/>`;
  }
  return {
    box: [-60, -214, 130, end + 214 + 26],
    body: `
<path d="${tail2}" fill="${sh}"/>
<path d="${WRAP}" fill="${c}"/>
<path d="M-50 -184 Q0 -172 50 -184 Q52 -178 46 -176 Q0 -164 -46 -176 Q-52 -178 -50 -184Z" fill="${sh}"/>
<ellipse cx="-28" cy="-198" rx="12" ry="4" fill="${hi}" opacity="0.7"/>
<path d="${tail}" fill="${c}"/>
<path d="M33 -188 L40 -188 L45 ${end} L37 ${end + 1} Z" fill="${sh}" opacity="0.6"/>
${deco}${fringe}
<ellipse cx="27" cy="-188" rx="15" ry="12" fill="${c}"/>
<ellipse cx="23" cy="-192" rx="6" ry="3.5" fill="${hi}" opacity="0.8"/>`,
  };
}

// =====================================================================================
// COATS: torso (rig frame) + sleeve (arm frame)
// =====================================================================================

const TORSO = 'M-38 -206 Q-60 -206 -64 -186 L-78 -104 Q-80 -86 -62 -86 L62 -86 Q80 -86 78 -104 L64 -186 Q60 -206 38 -206 Z';
const TORSO_SH = 'M40 -204 Q58 -204 64 -186 L78 -104 Q80 -86 62 -86 L50 -86 Q60 -142 40 -204 Z';
const TORSO_BOX: Box = [-84, -218, 168, 136];
const SLEEVE = 'M-17 -2 Q-18 -14 0 -14 Q18 -14 17 -2 L16 66 Q16 74 8 74 L-8 74 Q-16 74 -16 66 Z';
const SLEEVE_SH = 'M6 -13 Q18 -12 17 -2 L16 66 Q16 74 8 74 L4 74 Q10 30 6 -13Z';
const SLEEVE_BOX: Box = [-22, -16, 44, 94];

function buttons(fill: string, ys = [-176, -148, -120]) {
  return ys.map((y) => `<circle cx="0" cy="${y}" r="6.5" fill="${fill}"/><circle cx="-1.8" cy="${y - 1.8}" r="2.2" fill="#fff" opacity="0.55"/>`).join('');
}

function furBand(y1: number, y2: number, x1: number, x2: number, c = SNOW, step = 12) {
  let s = `<rect x="${x1}" y="${y1}" width="${x2 - x1}" height="${y2 - y1}" rx="${(y2 - y1) / 2}" fill="${c}"/>`;
  for (let x = x1 + 6; x <= x2 - 6; x += step) s += `<circle cx="${x}" cy="${y2 - 2}" r="${(y2 - y1) * 0.32}" fill="${c}"/>`;
  return s;
}

export interface CoatArt { torso: Art; sleeve: Art }

function paddedCoat(c: string): CoatArt {
  const sh = dark(c, 0.2), hi = light(c, 0.28), line = dark(c, 0.32);
  const quilt = [-170, -142, -114].map((y) => `<path d="M${-64 + (y + 186) * -0.16} ${y} Q0 ${y + 6} ${64 - (y + 186) * -0.16} ${y}" stroke="${line}" stroke-width="3" fill="none" opacity="0.45" stroke-linecap="round"/>`).join('');
  return {
    torso: {
      box: TORSO_BOX,
      body: `<path d="${TORSO}" fill="${c}"/><path d="${TORSO_SH}" fill="${sh}"/>
<ellipse cx="-38" cy="-164" rx="11" ry="22" fill="${hi}" opacity="0.55"/>${quilt}
<path d="M0 -200 L0 -88" stroke="${line}" stroke-width="3" opacity="0.5"/>
<rect x="-56" y="-118" width="26" height="6" rx="3" fill="${line}" opacity="0.5"/>
<rect x="30" y="-118" width="26" height="6" rx="3" fill="${line}" opacity="0.5"/>
${buttons('#f2c14e')}`,
    },
    sleeve: {
      box: SLEEVE_BOX,
      body: `<path d="${SLEEVE}" fill="${c}"/><path d="${SLEEVE_SH}" fill="${sh}"/>
<path d="M-15 26 Q0 30 15 26" stroke="${line}" stroke-width="3" fill="none" opacity="0.4"/>
<rect x="-17" y="60" width="34" height="15" rx="7" fill="${sh}"/>`,
    },
  };
}

function dublenka(): CoatArt {
  const c = '#b5794a', sh = '#93603a', hi = '#cf9867', trim = '#f6ead6';
  const toggle = (y: number) => `<rect x="-11" y="${y - 3.5}" width="22" height="7" rx="3.5" fill="#6b4226"/><path d="M-14 ${y} L-20 ${y}" stroke="#6b4226" stroke-width="2.5"/>`;
  return {
    torso: {
      box: TORSO_BOX,
      body: `<path d="${TORSO}" fill="${c}"/><path d="${TORSO_SH}" fill="${sh}"/>
<ellipse cx="-40" cy="-160" rx="10" ry="20" fill="${hi}" opacity="0.6"/>
<path d="M-7 -204 L7 -204 L9 -88 L-9 -88 Z" fill="${trim}"/>
${furBand(-102, -84, -80, 80, trim)}
<path d="M-44 -207 Q-30 -180 0 -192 Q30 -180 44 -207 Q0 -214 -44 -207Z" fill="${trim}"/>
${toggle(-170)}${toggle(-145)}${toggle(-120)}
<path d="M-50 -136 Q-40 -126 -30 -136" stroke="${sh}" stroke-width="3" fill="none"/>
<path d="M30 -136 Q40 -126 50 -136" stroke="${dark(sh, 0.15)}" stroke-width="3" fill="none"/>`,
    },
    sleeve: {
      box: SLEEVE_BOX,
      body: `<path d="${SLEEVE}" fill="${c}"/><path d="${SLEEVE_SH}" fill="${sh}"/>
${furBand(58, 76, -19, 19, trim, 9)}`,
    },
  };
}

function puffer(): CoatArt {
  const c = '#f28c28', sh = '#cf6f14', hi = '#ffb15e';
  const segs = [-178, -152, -126, -100];
  const lines = segs.map((y) => `<path d="M${-64 + (y + 186) * -0.17} ${y} Q0 ${y + 7} ${64 - (y + 186) * -0.17} ${y}" stroke="${sh}" stroke-width="4" fill="none" stroke-linecap="round"/>`).join('');
  const puffs = [-190, -164, -138, -112].map((y) => `<ellipse cx="-40" cy="${y}" rx="12" ry="4" fill="${hi}" opacity="0.8"/>`).join('');
  return {
    torso: {
      box: TORSO_BOX,
      body: `<path d="M-30 -216 L30 -216 L30 -198 L-30 -198 Z" fill="${sh}"/>
<path d="${TORSO}" fill="${c}"/><path d="${TORSO_SH}" fill="${sh}" opacity="0.7"/>${lines}${puffs}
<path d="M0 -204 L0 -88" stroke="#7a4a1c" stroke-width="3" opacity="0.6"/>
<rect x="-3" y="-200" width="6" height="12" rx="2" fill="#f4f7fb"/>`,
    },
    sleeve: {
      box: SLEEVE_BOX,
      body: `<path d="${SLEEVE}" fill="${c}"/><path d="${SLEEVE_SH}" fill="${sh}" opacity="0.7"/>
<path d="M-16 18 Q0 23 16 18 M-16 42 Q0 47 16 42" stroke="${sh}" stroke-width="3.5" fill="none" stroke-linecap="round"/>
<ellipse cx="-6" cy="4" rx="5" ry="8" fill="${hi}" opacity="0.8"/>
<rect x="-15" y="62" width="30" height="13" rx="5" fill="#3a4766"/>`,
    },
  };
}

function furCollarCoat(): CoatArt {
  const c = '#9c2f5a', sh = '#7b2246', hi = '#bd4f7a', fur = '#eef2f7', furSh = '#d6dfe9';
  let collar = '';
  [[-50, -198], [-34, -186], [-16, -180], [0, -178], [16, -180], [34, -186], [50, -198]].forEach(([x, y], i) => {
    collar += `<circle cx="${x}" cy="${y}" r="${13 - Math.abs(i - 3)}" fill="${fur}"/>`;
  });
  return {
    torso: {
      box: TORSO_BOX,
      body: `<path d="${TORSO}" fill="${c}"/><path d="${TORSO_SH}" fill="${sh}"/>
<ellipse cx="-38" cy="-158" rx="10" ry="22" fill="${hi}" opacity="0.6"/>
<rect x="-74" y="-136" width="148" height="12" rx="4" fill="${sh}"/>
<rect x="-10" y="-139" width="20" height="18" rx="4" fill="#f2c14e"/><rect x="-5" y="-134" width="10" height="8" rx="2" fill="${sh}"/>
<path d="M-60 -206 Q-66 -186 -50 -180 Q0 -166 50 -180 Q66 -186 60 -206 Q0 -216 -60 -206Z" fill="${fur}"/>${collar}
<path d="M30 -190 Q50 -186 60 -204 Q66 -186 50 -180 Q40 -178 30 -180Z" fill="${furSh}"/>
${furBand(-102, -84, -80, 80, fur)}
${buttons('#f2c14e', [-164, -112])}`,
    },
    sleeve: {
      box: SLEEVE_BOX,
      body: `<path d="${SLEEVE}" fill="${c}"/><path d="${SLEEVE_SH}" fill="${sh}"/>
${furBand(57, 77, -20, 20, fur, 10)}`,
    },
  };
}

// =====================================================================================
// MITTENS (arm frame; sit under the sleeve cuff). Thumb toward +x (the body side).
// =====================================================================================

function mitten(c: string, extra = '', cuff?: string): Art {
  const sh = dark(c, 0.22), hi = light(c, 0.3);
  return {
    box: [-24, 56, 48, 50],
    body: `
<ellipse cx="13" cy="80" rx="7" ry="10" fill="${sh}" transform="rotate(-18 13 80)"/>
<rect x="-15" y="62" width="30" height="40" rx="14" fill="${c}"/>
<path d="M6 63 Q15 64 15 78 L15 88 Q15 102 1 102 Q12 92 6 63Z" fill="${sh}" opacity="0.8"/>
<ellipse cx="-6" cy="78" rx="4.5" ry="7" fill="${hi}" opacity="0.7"/>
${cuff ? `<rect x="-15" y="62" width="30" height="14" rx="6" fill="${cuff}"/>` : ''}${extra}`,
  };
}

function snowflakeSmall(cx: number, cy: number, r: number, col = '#fff') {
  let s = '';
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6;
    s += `<path d="M${(cx - Math.cos(a) * r).toFixed(1)} ${(cy - Math.sin(a) * r).toFixed(1)} L${(cx + Math.cos(a) * r).toFixed(1)} ${(cy + Math.sin(a) * r).toFixed(1)}" stroke="${col}" stroke-width="2.6" stroke-linecap="round"/>`;
  }
  return s;
}

// =====================================================================================
// BOOTS (leg frame; screen-left foot, toe toward −x). Sole at y = 96.
// =====================================================================================

function valenki(c: string, embroidery = false): Art {
  const sh = dark(c, 0.18), hi = light(c, 0.3), gal = '#2b3245';
  const emb = embroidery
    ? `<circle cx="0" cy="44" r="5" fill="#d8434e"/><circle cx="-9" cy="48" r="3" fill="#2f6b4f"/><circle cx="9" cy="48" r="3" fill="#2f6b4f"/><circle cx="0" cy="56" r="3" fill="#f2c14e"/>`
    : '';
  return {
    box: [-32, 22, 56, 76],
    body: `
<path d="M-17 34 Q-17 26 -9 26 L9 26 Q17 26 17 34 L17 84 L-17 84 Z" fill="${c}"/>
<path d="M-26 86 Q-26 74 -17 70 L17 70 Q21 80 20 90 Z" fill="${c}"/>
<path d="M6 26 L9 26 Q17 26 17 34 L17 86 L8 86 Q12 56 6 26Z" fill="${sh}"/>
<ellipse cx="-8" cy="44" rx="4" ry="11" fill="${hi}" opacity="0.6"/>
<rect x="-17" y="26" width="34" height="8" rx="4" fill="${hi}"/>${emb}
<path d="M-29 84 Q-30 96 -18 96 L10 96 Q21 96 21 84 Q0 80 -29 84Z" fill="${gal}"/>
<path d="M-22 87 Q-14 85 -6 86" stroke="#5a6480" stroke-width="2.5" stroke-linecap="round"/>`,
  };
}

function snowBoots(): Art {
  const c = '#3d6db3', sh = '#2c548f', fur = '#efe6d6', strap = '#f28c28', sole = '#dfe6ee';
  return {
    box: [-32, 40, 56, 58],
    body: `
<path d="M-16 56 L16 56 L17 86 L-16 86 Z" fill="${c}"/>
<path d="M-28 90 Q-28 76 -16 72 L16 72 Q22 80 20 90 Z" fill="${c}"/>
<path d="M6 56 L16 56 L18 90 L8 90 Q12 70 6 56Z" fill="${sh}"/>
<rect x="-17" y="66" width="34" height="8" rx="4" fill="${strap}"/>
<circle cx="10" cy="70" r="3" fill="#f4f7fb"/>
<path d="M-30 88 Q-30 97 -20 97 L12 97 Q22 97 22 88 Z" fill="${sole}"/>
<path d="M-30 93 L22 93" stroke="#b9c3cf" stroke-width="2.5"/>
${furBand(46, 60, -20, 20, fur, 10)}`,
  };
}

// =====================================================================================
// Variant art registry: variant id → pieces
// =====================================================================================

export interface VariantArt {
  hat?: Art;
  scarf?: Art;
  mitten?: Art;
  torso?: Art;
  sleeve?: Art;
  boot?: Art;
}

const coat = (c: CoatArt): VariantArt => ({ torso: c.torso, sleeve: c.sleeve });

export const VARIANT_ART: Record<string, () => VariantArt> = {
  'hat.pompom.red': () => ({ hat: pompomHat('#d8434e') }),
  'hat.pompom.blue': () => ({ hat: pompomHat('#3d6db3') }),
  'hat.pompom.green': () => ({ hat: pompomHat('#2f7a55') }),
  'hat.ushanka': () => ({ hat: ushanka() }),
  'hat.earflap': () => ({ hat: earflapHat() }),
  'hat.kokoshnik': () => ({ hat: kokoshnik() }),

  'scarf.stripe': () => ({ scarf: scarf('#d8434e', { stripe: SNOW }) }),
  'scarf.green': () => ({ scarf: scarf('#3f8a5c', { ribs: true }) }),
  'scarf.blue': () => ({ scarf: scarf('#4f86c6', { tailEnd: -104, tassels: true, ribs: true }) }),
  'scarf.gold': () => ({ scarf: scarf('#e9b23e', { dots: SNOW }) }),

  'mittens.red': () => ({ mitten: mitten('#d8434e', snowflakeSmall(-1, 88, 7)) }),
  'mittens.string': () => ({
    mitten: mitten('#3d6db3', `<path d="M-14 70 Q-26 72 -22 56" stroke="#f4f7fb" stroke-width="3" fill="none" stroke-linecap="round"/>
<path d="M-15 84 L15 84" stroke="#f4f7fb" stroke-width="4"/>`, '#f4f7fb'),
  }),
  'mittens.felt': () => ({
    mitten: mitten('#9aa3ad', `<path d="M-11 74 Q-11 98 0 98 Q11 98 11 74" stroke="#7b838d" stroke-width="2" stroke-dasharray="3 3" fill="none"/>`),
  }),

  'coat.padded.red': () => coat(paddedCoat('#d8434e')),
  'coat.padded.blue': () => coat(paddedCoat('#3d6db3')),
  'coat.dublenka': () => coat(dublenka()),
  'coat.puffer': () => coat(puffer()),
  'coat.furcollar': () => coat(furCollarCoat()),

  'boots.valenki.grey': () => ({ boot: valenki('#8d939c') }),
  'boots.valenki.white': () => ({ boot: valenki('#eef1f5', true) }),
  'boots.snow': () => ({ boot: snowBoots() }),
};
